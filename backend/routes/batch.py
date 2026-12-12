import asyncio
import csv
import io
import logging
import re

import pandas as pd
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from clerk_auth import require_user
from core.config import BATCH_CHUNK, HEMO, MAX_BATCH_ROWS, MAX_UPLOAD_BYTES
from core.db import db
from routes.system import check_type
from services import datasets, features
from services.model_registry import registry
from services.records import build_record, get_settings, new_id, now_iso

log = logging.getLogger("hemoguard.batch")
router = APIRouter(prefix="/api/batch")
LIST_PROJ = {"_id": 0, "user_id": 0, "valid_rows": 0, "results": 0, "errors": 0}


def _safe_name(name: str) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]", "_", (name or "upload.csv").split("/")[-1].split("\\")[-1])[:80]
    return base or "upload.csv"


@router.get("/template/{model_type}")
async def template(model_type: str, user: dict = Depends(require_user)):
    check_type(model_type)
    keys = [f["key"] for f in features.FIELDS[model_type]]
    df = datasets.load(model_type)
    sample = df.sample(n=8, random_state=3)[keys].copy()
    if model_type == HEMO:
        sample["PATIENT_RACE"] = sample["PATIENT_RACE"].fillna("")
    buf = io.StringIO()
    sample.to_csv(buf, index=False)
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="hemoguard_{model_type}_template.csv"'})


@router.post("/validate")
async def validate(model_type: str = Form(...), file: UploadFile = File(...), user: dict = Depends(require_user)):
    check_type(model_type)
    name = _safe_name(file.filename)
    if not name.lower().endswith(".csv"):
        raise HTTPException(400, "Only .csv files are accepted")
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit")
    try:
        df = pd.read_csv(io.BytesIO(raw), dtype=str, keep_default_na=False, na_values=[""])
    except Exception:
        raise HTTPException(400, "The file could not be parsed as CSV")
    if len(df) == 0:
        raise HTTPException(400, "The CSV file has no data rows")
    if len(df) > MAX_BATCH_ROWS:
        raise HTTPException(400, f"A batch can contain at most {MAX_BATCH_ROWS} rows")
    df.columns = [c.strip() for c in df.columns]
    required = [f["key"] for f in features.FIELDS[model_type]]
    missing_cols = [c for c in required if c not in df.columns]
    other_model = "pre_analytical" if model_type == HEMO else HEMO
    other_cols = [c for c in df.columns if c in {f["key"] for f in features.FIELDS[other_model]}]
    if missing_cols:
        hint = " These columns belong to the other model — check the selected model." if other_cols else ""
        raise HTTPException(422, {"message": f"Missing required columns: {', '.join(missing_cols)}.{hint}",
                                  "missing_columns": missing_cols, "found_columns": list(df.columns), "required_columns": required})
    schema = await asyncio.to_thread(features.schema, model_type)
    del schema
    valid, errors, invalid_rows = [], [], 0
    records = df[required].where(df[required].notna(), None).to_dict(orient="records")
    for i, row in enumerate(records, start=2):
        clean, errs = features.validate_row(model_type, row)
        if errs:
            invalid_rows += 1
            errors.extend({"row": i, **e} for e in errs)
        else:
            valid.append({"row": i, "values": clean})
    job = {"id": new_id("BATCH"), "user_id": user["user_id"], "created_at": now_iso(), "model_type": model_type,
           "filename": name, "status": "validated", "total_rows": len(df), "valid_rows_count": len(valid),
           "invalid_rows": invalid_rows, "extra_columns": [c for c in df.columns if c not in required],
           "missing_values": {c: int(df[c].isna().sum()) for c in required},
           "preview": df.head(15).where(df.head(15).notna(), None).to_dict(orient="records"),
           "errors": errors[:5000], "error_count": len(errors), "valid_rows": valid, "processed": 0, "results": [], "summary": None}
    await db.batch_jobs.insert_one(dict(job))
    return {k: v for k, v in job.items() if k not in ("valid_rows", "user_id")} | {"errors": errors[:200]}


async def _run(job_id: str, user_id: str):
    job = await db.batch_jobs.find_one({"id": job_id})
    m, settings = job["model_type"], await get_settings(user_id)
    rows, results = job["valid_rows"], []
    try:
        for start in range(0, len(rows), BATCH_CHUNK):
            chunk = rows[start:start + BATCH_CHUNK]
            probs = await asyncio.to_thread(registry.predict, m, [r["values"] for r in chunk])
            recs = [build_record(user_id, m, r["values"], float(p), settings, source="batch", batch_id=job_id) for r, p in zip(chunk, probs)]
            await db.predictions.insert_many([dict(r) for r in recs])
            results.extend({"row": r["row"], "prediction_id": rec["id"], "probability": rec["probability"],
                            "risk_category": rec["risk_category"], "predicted_label": rec["predicted_label"]} for r, rec in zip(chunk, recs))
            await db.batch_jobs.update_one({"id": job_id}, {"$set": {"processed": len(results)}})
        n = len(results)
        cats = {c: sum(1 for r in results if r["risk_category"] == c) for c in ("High", "Moderate", "Low")}
        summary = {"processed": n, "high": cats["High"], "moderate": cats["Moderate"], "low": cats["Low"],
                   "avg_probability": (sum(r["probability"] for r in results) / n) if n else 0,
                   "threshold": registry.threshold(m, settings)[0], "model_version": registry.version(m)["label"]}
        await db.batch_jobs.update_one({"id": job_id}, {"$set": {"status": "completed", "results": results, "summary": summary,
                                                                 "completed_at": now_iso(), "valid_rows": []}})
    except Exception as exc:
        log.error("batch %s failed: %s", job_id, exc)
        await db.batch_jobs.update_one({"id": job_id}, {"$set": {"status": "failed", "failure": "Batch processing failed. Please try again."}})


@router.post("/{job_id}/run")
async def run(job_id: str, background: BackgroundTasks, user: dict = Depends(require_user)):
    job = await db.batch_jobs.find_one({"id": job_id, "user_id": user["user_id"]}, LIST_PROJ)
    if not job:
        raise HTTPException(404, "Batch not found")
    if job["status"] != "validated":
        raise HTTPException(409, f"Batch is already {job['status']}")
    if job["valid_rows_count"] == 0:
        raise HTTPException(400, "No valid rows to process")
    if registry.models[job["model_type"]].status != "ready":
        raise HTTPException(503, "Model is not ready")
    claimed = await db.batch_jobs.update_one({"id": job_id, "user_id": user["user_id"], "status": "validated"},
                                             {"$set": {"status": "running", "started_at": now_iso()}})
    if not claimed.modified_count:
        raise HTTPException(409, "Batch is already running")
    background.add_task(_run, job_id, user["user_id"])
    return {"id": job_id, "status": "running"}


@router.get("")
async def list_jobs(user: dict = Depends(require_user)):
    return await db.batch_jobs.find({"user_id": user["user_id"]}, LIST_PROJ).sort("created_at", -1).to_list(100)


@router.get("/{job_id}")
async def job_detail(job_id: str, user: dict = Depends(require_user)):
    job = await db.batch_jobs.find_one({"id": job_id, "user_id": user["user_id"]}, {"_id": 0, "user_id": 0, "valid_rows": 0})
    if not job:
        raise HTTPException(404, "Batch not found")
    job["errors"] = job.get("errors", [])[:200]
    return job


def _csv(rows, header, filename):
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=header, extrasaction="ignore")
    w.writeheader()
    w.writerows(rows)
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/{job_id}/errors.csv")
async def errors_csv(job_id: str, user: dict = Depends(require_user)):
    job = await db.batch_jobs.find_one({"id": job_id, "user_id": user["user_id"]}, {"errors": 1})
    if not job:
        raise HTTPException(404, "Batch not found")
    return _csv(job.get("errors", []), ["row", "column", "value", "error"], f"{job_id}_validation_errors.csv")


@router.get("/{job_id}/results.csv")
async def results_csv(job_id: str, user: dict = Depends(require_user)):
    job = await db.batch_jobs.find_one({"id": job_id, "user_id": user["user_id"]}, {"_id": 0})
    if not job or job["status"] != "completed":
        raise HTTPException(404, "Completed batch not found")
    preds = await db.predictions.find({"batch_id": job_id, "user_id": user["user_id"]}, {"_id": 0, "id": 1, "inputs": 1, "threshold": 1}).to_list(MAX_BATCH_ROWS)
    by_id = {p["id"]: p for p in preds}
    keys = [f["key"] for f in features.FIELDS[job["model_type"]]]
    rows = []
    for r in job["results"]:
        p = by_id.get(r["prediction_id"])
        if p is None:
            continue
        rows.append({"csv_row": r["row"], "prediction_id": r["prediction_id"], **p.get("inputs", {}),
                     "probability": f"{r['probability']:.6f}", "threshold": f"{p.get('threshold', 0):.6f}",
                     "predicted_label": r["predicted_label"], "risk_category": r["risk_category"]})
    return _csv(rows, ["csv_row", "prediction_id", *keys, "probability", "threshold", "predicted_label", "risk_category"], f"{job_id}_predictions.csv")


@router.delete("/{job_id}")
async def delete_job(job_id: str, user: dict = Depends(require_user)):
    res = await db.batch_jobs.delete_one({"id": job_id, "user_id": user["user_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Batch not found")
    removed = await db.predictions.delete_many({"batch_id": job_id, "user_id": user["user_id"]})
    return {"deleted": job_id, "predictions_removed": removed.deleted_count}
