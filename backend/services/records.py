import secrets
from datetime import datetime, timezone

from core.config import DEFAULT_SETTINGS, HEMO
from core.db import db
from services import rules
from services.model_registry import registry


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(4).upper()}"


async def get_settings(user_id: str) -> dict:
    doc = await db.app_settings.find_one({"user_id": user_id}, {"_id": 0, "user_id": 0})
    return {**DEFAULT_SETTINGS, **(doc or {})}


def cutoffs(model_type: str, settings: dict) -> tuple[float, float, str]:
    thr, src = registry.threshold(model_type, settings)
    moderate = settings["hemolysis_moderate_cutoff"] if model_type == HEMO else settings["pre_moderate_cutoff"]
    return thr, min(float(moderate), thr), src


def build_record(user_id: str, model_type: str, values: dict, prob: float, settings: dict,
                 explanation=None, source="single", batch_id=None) -> dict:
    thr, moderate, src = cutoffs(model_type, settings)
    cat = rules.categorize(prob, thr, moderate)
    return {
        "id": new_id("HG"), "user_id": user_id, "created_at": now_iso(), "model_type": model_type,
        "source": source, "batch_id": batch_id, "inputs": values, "probability": float(prob),
        "threshold": thr, "threshold_source": src, "moderate_cutoff": moderate,
        "predicted_label": int(prob >= thr), "risk_category": cat,
        "model_version": registry.version(model_type), "review_status": rules.review_status(cat),
        "observations": rules.observations(model_type, values), "explanation": explanation,
        "ai_summary": None, "reviewed_at": None,
    }
