import asyncio
import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from clerk_auth import require_user
from services import recollect as rc

router = APIRouter(prefix="/api/recollect", dependencies=[Depends(require_user)])


class Params(BaseModel):
    cutoff: float = Field(50, gt=0, le=5000)
    min_samples: int = Field(30, ge=1, le=10000)
    filters: dict[str, str] = {}


def _params(raw: str | None) -> Params:
    try:
        return Params(**json.loads(raw)) if raw else Params()
    except (json.JSONDecodeError, ValueError) as e:
        raise HTTPException(422, f"Invalid parameters: {e}")


@router.get("/fields")
async def fields():
    return {"fields": [{"key": k, "label": v["label"], "required": v.get("required", False)} for k, v in rc.FIELDS.items()],
            "aacc": await asyncio.to_thread(rc.aacc_meta)}


@router.post("/aacc")
async def aacc(params: Params):
    costs = rc.aacc_costs()
    spec = await asyncio.to_thread(rc.aacc_specimens)
    res = await asyncio.to_thread(rc.analyze, spec, params.cutoff, params.min_samples, params.filters, costs.get)
    return {"source": "aacc", **res}


async def _read(file: UploadFile) -> bytes:
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(415, "Upload a .csv file")
    raw = await file.read(rc.MAX_UPLOAD_BYTES + 1)
    if len(raw) > rc.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File exceeds the 20 MB limit")
    return raw


@router.post("/upload/columns")
async def upload_columns(file: UploadFile = File(...)):
    raw = await _read(file)
    try:
        df = await asyncio.to_thread(rc.read_upload, raw)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if df.empty:
        raise HTTPException(422, "The file has no data rows")
    cols = list(df.columns)
    return {"columns": cols, "rows": len(df), "preview": df.head(5).to_dict(orient="records"), "suggested": rc.suggest_mapping(cols)}


@router.post("/upload/analyze")
async def upload_analyze(file: UploadFile = File(...), mapping: str = Form(...), params: str | None = Form(None),
                         cost_per_redraw: float | None = Form(None), single_threshold: float | None = Form(None)):
    raw = await _read(file)
    p = _params(params)
    try:
        m = json.loads(mapping)
        df = await asyncio.to_thread(rc.read_upload, raw)
        std, report = await asyncio.to_thread(rc.standardize, df, m)
    except (ValueError, json.JSONDecodeError) as e:
        raise HTTPException(422, str(e))
    if single_threshold and "redraw_threshold" not in std:
        std["redraw_threshold"] = single_threshold
    spec = await asyncio.to_thread(rc.to_specimens, std)
    if spec.empty:
        raise HTTPException(422, "No rows with a valid numeric hemolysis index")
    cost = (lambda _e: cost_per_redraw) if cost_per_redraw and cost_per_redraw > 0 else (lambda _e: None)
    res = await asyncio.to_thread(rc.analyze, spec, p.cutoff, p.min_samples, p.filters, cost)
    report["threshold_source"] = ("Mapped column" if m.get("redraw_threshold") else
                                  f"Single threshold HI > {single_threshold:g}" if single_threshold else "None — redraw analysis unavailable")
    report["cost_source"] = f"{cost_per_redraw:.2f} per redraw (entered)" if cost_per_redraw else "Not provided"
    return {"source": "upload", "validation": report, **res}
