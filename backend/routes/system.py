import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from clerk_auth import require_user
from core.config import DEFAULT_SETTINGS, DISCLAIMER, MODEL_TYPES, ORIGINAL_DIR
from core.db import db
from services import datasets, features, rules
from services.model_registry import registry
from services.records import get_settings, now_iso

public = APIRouter(prefix="/api")
router = APIRouter(prefix="/api", dependencies=[Depends(require_user)])


def check_type(model_type: str):
    if model_type not in MODEL_TYPES:
        raise HTTPException(404, "Unknown model type")


@public.get("/health")
async def health():
    return {"status": "ok", "models_ready": registry.ready.is_set(),
            "models": {m: registry.models[m].status for m in MODEL_TYPES}}


@router.get("/models/status")
async def models_status():
    return {m: {"status": lm.status, "variant": lm.variant, "version": registry.version(m)["label"] if lm.sha else None,
                "explainer": lm.explainer is not None, "global_shap_ready": lm.global_shap is not None}
            for m, lm in registry.models.items()}


@router.get("/models/info")
async def models_info(user: dict = Depends(require_user)):
    s = await get_settings(user["user_id"])
    return {"models": [registry.info(m, s) for m in MODEL_TYPES], "disclaimer": DISCLAIMER}


@router.get("/models/{model_type}/schema")
async def model_schema(model_type: str):
    check_type(model_type)
    return {"model_type": model_type, "fields": await asyncio.to_thread(features.schema, model_type)}


@router.get("/models/hemolysis/original-pr-curve")
async def original_pr_curve():
    path = ORIGINAL_DIR / "precision_recall_curve.png"
    if not path.exists():
        raise HTTPException(404, "Not available")
    return FileResponse(path, media_type="image/png")


@router.get("/xai/global/{model_type}")
async def global_xai(model_type: str):
    check_type(model_type)
    lm = registry.models[model_type]
    if lm.status != "ready":
        return {"status": lm.status}
    if lm.explainer is None:
        return {"status": "unsupported"}
    if lm.global_shap is None:
        return {"status": "computing"}
    return {"status": "ready", **lm.global_shap}


@router.get("/rules")
async def rule_catalog():
    return {"rules": rules.RULE_CATALOG,
            "note": "General educational guidance derived from transparent rules on the submitted inputs. Not a laboratory SOP."}


@router.get("/project-files")
async def project_files():
    return await asyncio.to_thread(datasets.project_analysis_files)


class SettingsIn(BaseModel):
    hemolysis_moderate_cutoff: float = Field(ge=0, le=1)
    pre_threshold: float = Field(gt=0, lt=1)
    pre_moderate_cutoff: float = Field(ge=0, le=1)
    ai_summary_enabled: bool
    ai_summary_auto: bool
    project_title: str = Field(min_length=3, max_length=200)
    project_overview: str = Field(max_length=3000)
    team_members: str = Field("", max_length=500)
    supervisor: str = Field("", max_length=200)
    institution: str = Field("", max_length=200)
    academic_year: str = Field("", max_length=50)


@router.get("/settings")
async def read_settings(user: dict = Depends(require_user)):
    s = await get_settings(user["user_id"])
    return {**s, "defaults": DEFAULT_SETTINGS, "hemolysis_threshold": registry.thresholds.get("hemolysis")}


@router.put("/settings")
async def write_settings(body: SettingsIn, user: dict = Depends(require_user)):
    data = body.model_dump()
    await db.app_settings.update_one({"user_id": user["user_id"]}, {"$set": {**data, "updated_at": now_iso()}}, upsert=True)
    return await get_settings(user["user_id"])


async def sync_metadata():
    """Persist model and dataset metadata snapshots once models are loaded."""
    await asyncio.to_thread(registry.ready.wait, 600)
    for m in MODEL_TYPES:
        info = registry.info(m, DEFAULT_SETTINGS)
        info = {k: v for k, v in info.items() if k != "evaluation"}
        await db.model_metadata.update_one({"key": m}, {"$set": {**json.loads(json.dumps(info)), "key": m, "synced_at": now_iso()}}, upsert=True)
        meta = await asyncio.to_thread(datasets.meta, m)
        await db.dataset_metadata.update_one({"key": m}, {"$set": {**meta, "synced_at": now_iso()}}, upsert=True)
