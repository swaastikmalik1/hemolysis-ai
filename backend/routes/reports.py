import asyncio

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from clerk_auth import require_user
from core.db import db
from services import reports, rules
from services.records import get_settings

router = APIRouter(prefix="/api/reports")


@router.get("/prediction/{pid}")
async def prediction_pdf(pid: str, user: dict = Depends(require_user)):
    rec = await db.predictions.find_one({"id": pid, "user_id": user["user_id"]}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Prediction not found")
    notes = await db.review_notes.find({"prediction_id": pid}, {"_id": 0}).sort("created_at", 1).to_list(100)
    settings = await get_settings(user["user_id"])
    rec_text = rules.review_recommendation(rec["model_type"], rec["risk_category"], rec.get("observations", []))
    pdf = await asyncio.to_thread(reports.prediction_report, rec, notes, settings["project_title"], rec_text)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="HemoGuard_{pid}.pdf"'})


@router.get("/batch/{job_id}")
async def batch_pdf(job_id: str, user: dict = Depends(require_user)):
    job = await db.batch_jobs.find_one({"id": job_id, "user_id": user["user_id"]}, {"_id": 0, "valid_rows": 0, "errors": 0})
    if not job or job["status"] != "completed":
        raise HTTPException(404, "Completed batch not found")
    settings = await get_settings(user["user_id"])
    pdf = await asyncio.to_thread(reports.batch_report, job, settings["project_title"])
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="HemoGuard_{job_id}.pdf"'})
