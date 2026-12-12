import asyncio
import csv
import io
import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from clerk_auth import require_user
from core.config import MODEL_LABELS
from core.db import db
from routes.system import check_type
from services import ai_summary, features, rules
from services.model_registry import registry
from services.records import build_record, get_settings, new_id, now_iso

log = logging.getLogger("hemoguard.predictions")
router = APIRouter(prefix="/api")
PROJ = {"_id": 0, "user_id": 0}


def _filters(user_id, q=None, model_type=None, risk_category=None, review_status=None, source=None, date_from=None, date_to=None):
    f = {"user_id": user_id}
    if q:
        f["id"] = {"$regex": re.escape(q.strip().upper())}
    if model_type:
        f["model_type"] = model_type
    if risk_category:
        f["risk_category"] = risk_category
    if review_status:
        f["review_status"] = review_status
    if source:
        f["source"] = source
    if date_from or date_to:
        f["created_at"] = {}
        if date_from:
            f["created_at"]["$gte"] = date_from
        if date_to:
            f["created_at"]["$lte"] = date_to + "T23:59:59.999999+00:00" if len(date_to) == 10 else date_to
    return f


@router.post("/predict/{model_type}")
async def predict(model_type: str, payload: dict, user: dict = Depends(require_user)):
    check_type(model_type)
    clean, errors = features.validate_row(model_type, payload)
    if errors:
        raise HTTPException(422, {"message": "Input validation failed", "errors": errors})
    try:
        prob = float((await asyncio.to_thread(registry.predict, model_type, [clean]))[0])
        explanation = await asyncio.to_thread(registry.explain, model_type, clean)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))
    settings = await get_settings(user["user_id"])
    rec = build_record(user["user_id"], model_type, clean, prob, settings, explanation)
    await db.predictions.insert_one(dict(rec))
    rec.pop("user_id")
    rec["recommendation"] = rules.review_recommendation(model_type, rec["risk_category"], rec["observations"])
    log.info("prediction %s %s p=%.4f", rec["id"], model_type, prob)
    return rec


@router.get("/predictions")
async def list_predictions(user: dict = Depends(require_user), q: str | None = None, model_type: str | None = None,
                           risk_category: str | None = None, review_status: str | None = None, source: str | None = None,
                           date_from: str | None = None, date_to: str | None = None,
                           page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    f = _filters(user["user_id"], q, model_type, risk_category, review_status, source, date_from, date_to)
    total = await db.predictions.count_documents(f)
    items = await db.predictions.find(f, {**PROJ, "explanation": 0}).sort("created_at", -1).skip((page - 1) * page_size).limit(page_size).to_list(page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/predictions/export")
async def export_predictions(user: dict = Depends(require_user), q: str | None = None, model_type: str | None = None,
                             risk_category: str | None = None, review_status: str | None = None, source: str | None = None,
                             date_from: str | None = None, date_to: str | None = None):
    f = _filters(user["user_id"], q, model_type, risk_category, review_status, source, date_from, date_to)
    items = await db.predictions.find(f, {**PROJ, "explanation": 0}).sort("created_at", -1).to_list(20000)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["prediction_id", "timestamp", "model_type", "source", "batch_id", "probability", "threshold", "predicted_label",
                "risk_category", "review_status", "model_version", "inputs_json"])
    for r in items:
        w.writerow([r["id"], r["created_at"], r["model_type"], r["source"], r.get("batch_id") or "", f"{r['probability']:.6f}",
                    f"{r['threshold']:.6f}", r["predicted_label"], r["risk_category"], r["review_status"], r["model_version"]["label"],
                    json.dumps(r["inputs"])])
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="hemoguard_predictions.csv"'})


async def owned(pid: str, user_id: str) -> dict:
    rec = await db.predictions.find_one({"id": pid, "user_id": user_id}, PROJ)
    if not rec:
        raise HTTPException(404, "Prediction not found")
    return rec


@router.get("/predictions/{pid}")
async def prediction_detail(pid: str, user: dict = Depends(require_user)):
    rec = await owned(pid, user["user_id"])
    rec["notes"] = await db.review_notes.find({"prediction_id": pid}, {"_id": 0, "user_id": 0}).sort("created_at", 1).to_list(200)
    rec["recommendation"] = rules.review_recommendation(rec["model_type"], rec["risk_category"], rec.get("observations", []))
    rec["model_label"] = MODEL_LABELS[rec["model_type"]]
    return rec


class ReviewIn(BaseModel):
    review_status: str = Field(pattern="^(Reviewed|Pending review)$")
    note: str | None = Field(None, max_length=2000)
    author: str | None = Field(None, max_length=120)


class NoteIn(BaseModel):
    note: str = Field(min_length=1, max_length=2000)
    author: str | None = Field(None, max_length=120)


async def _add_note(pid, user_id, note, author):
    doc = {"id": new_id("NOTE"), "prediction_id": pid, "user_id": user_id, "note": note.strip(),
           "author": (author or "Reviewer").strip(), "created_at": now_iso()}
    await db.review_notes.insert_one(dict(doc))
    doc.pop("user_id")
    return doc


@router.patch("/predictions/{pid}/review")
async def review(pid: str, body: ReviewIn, user: dict = Depends(require_user)):
    await owned(pid, user["user_id"])
    # Only review fields change; the original model output is immutable.
    await db.predictions.update_one({"id": pid, "user_id": user["user_id"]},
                                    {"$set": {"review_status": body.review_status,
                                              "reviewed_at": now_iso() if body.review_status == "Reviewed" else None}})
    if body.note and body.note.strip():
        await _add_note(pid, user["user_id"], body.note, body.author)
    return await prediction_detail(pid, user)


@router.post("/predictions/{pid}/notes")
async def add_note(pid: str, body: NoteIn, user: dict = Depends(require_user)):
    await owned(pid, user["user_id"])
    return await _add_note(pid, user["user_id"], body.note, body.author)


@router.delete("/predictions/{pid}")
async def delete_prediction(pid: str, user: dict = Depends(require_user)):
    res = await db.predictions.delete_one({"id": pid, "user_id": user["user_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Prediction not found")
    await db.review_notes.delete_many({"prediction_id": pid})
    return {"deleted": pid}


@router.post("/predictions/{pid}/ai-summary")
async def ai_summary_stream(pid: str, user: dict = Depends(require_user)):
    rec = await owned(pid, user["user_id"])
    settings = await get_settings(user["user_id"])
    if not settings["ai_summary_enabled"]:
        raise HTTPException(403, "AI summaries are disabled in Settings")

    async def events():
        parts = []
        try:
            async for delta in ai_summary.stream_summary(rec):
                parts.append(delta)
                yield f"data: {json.dumps({'delta': delta})}\n\n"
            text = "".join(parts).strip()
            summary = {"text": text, "model": f"{ai_summary.PROVIDER}/{ai_summary.MODEL}", "created_at": now_iso(), "label": "AI-generated"}
            await db.predictions.update_one({"id": pid, "user_id": user["user_id"]}, {"$set": {"ai_summary": summary}})
            yield f"data: {json.dumps({'done': True, 'summary': summary})}\n\n"
        except Exception as exc:
            log.error("AI summary failed for %s: %s", pid, exc)
            msg = "AI summary is unavailable right now."
            if "budget" in str(exc).lower() or "402" in str(exc):
                msg = "AI summary unavailable: the Universal Key balance is exhausted."
            yield f"data: {json.dumps({'error': msg})}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
