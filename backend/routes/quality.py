import asyncio
import json
import logging
import uuid
from collections import OrderedDict

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from core.db import db
from services import quality as q
from services.quality_report import quality_report
from services.storage import APP_NAME, get_object, put_object
from services.records import now_iso

router = APIRouter(prefix="/api/quality")
log = logging.getLogger("quality")
_cache: OrderedDict = OrderedDict()
DEFAULTS = {"global_cutoff": None, "test_cutoffs": {}, "min_specimens": 30, "unit_names": {}}
AACC = {"id": q.AACC_ID, "label": "AACC demonstration dataset", "original_filename": None, "analyser": "", "demo": True}


class UnitName(BaseModel):
    name: str = Field("", max_length=80)
    department: str = Field("", max_length=80)


class Settings(BaseModel):
    global_cutoff: float | None = Field(None, gt=0, le=10000)
    test_cutoffs: dict[str, float] = {}
    min_specimens: int = Field(30, ge=5, le=100000)
    unit_names: dict[str, UnitName] = {}


class AnalyzeBody(BaseModel):
    dataset_id: str
    filters: dict[str, str] = {}


class CompareBody(BaseModel):
    previous_id: str
    current_id: str


async def _settings(uid: str) -> dict:
    doc = await db.quality_settings.find_one({"user_id": uid}, {"_id": 0, "user_id": 0})
    return {**DEFAULTS, **(doc or {})}


async def _dataset(uid: str, dataset_id: str) -> dict:
    if dataset_id == q.AACC_ID:
        return AACC
    doc = await db.quality_datasets.find_one({"id": dataset_id, "user_id": uid, "is_deleted": False}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Dataset not found")
    return doc


async def _records(ds: dict):
    key = ds["id"]
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    if ds.get("demo"):
        rec, val = await asyncio.to_thread(q.load_aacc)
    else:
        try:
            raw = await run_in_threadpool(get_object, ds["storage_path"])
        except Exception as e:  # noqa: BLE001
            log.exception("storage read failed")
            raise HTTPException(502, f"Could not read the stored file: {type(e).__name__}")
        rec, val = await asyncio.to_thread(lambda: q.standardize(q.read_csv(raw), ds["mapping"]))
    _cache[key] = (rec, val)
    while len(_cache) > 6:
        _cache.popitem(last=False)
    return rec, val


async def _read_upload(file: UploadFile) -> bytes:
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(415, "Upload a .csv file")
    raw = await file.read(q.MAX_UPLOAD_BYTES + 1)
    if len(raw) > q.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File exceeds the 20 MB limit")
    return raw


@router.get("/fields")
async def fields(user: dict = Depends(require_user)):
    return [{"key": k, "label": v[0], "required": v[1]} for k, v in q.FIELDS.items()]


@router.post("/inspect")
async def inspect(file: UploadFile = File(...), user: dict = Depends(require_user)):
    raw = await _read_upload(file)
    try:
        df = await asyncio.to_thread(q.read_csv, raw)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if df.empty:
        raise HTTPException(422, "The file has no data rows")
    cols = list(df.columns)
    return {"columns": cols, "rows": len(df), "preview": df.head(5).to_dict(orient="records"), "suggested": q.suggest_mapping(cols)}


@router.post("/datasets")
async def create_dataset(file: UploadFile = File(...), mapping: str = Form(...), label: str = Form(...),
                         analyser: str = Form(""), user: dict = Depends(require_user)):
    raw = await _read_upload(file)
    label = label.strip()[:80]
    if not label:
        raise HTTPException(422, "Enter a period or dataset label")
    try:
        m = {k: v for k, v in json.loads(mapping).items() if k in q.FIELDS and isinstance(v, str) and v}
        rec, val = await asyncio.to_thread(lambda: q.standardize(q.read_csv(raw), m))
    except (ValueError, json.JSONDecodeError) as e:
        raise HTTPException(422, str(e))
    if not len(rec):
        raise HTTPException(422, "No records with a specimen ID and a valid hemolysis index")
    did = str(uuid.uuid4())
    path = f"{APP_NAME}/quality/{user['user_id']}/{did}.csv"
    try:
        stored = await run_in_threadpool(put_object, path, raw, "text/csv")
    except Exception as e:  # noqa: BLE001
        log.exception("storage write failed")
        raise HTTPException(502, f"Could not store the file: {type(e).__name__}")
    doc = {"id": did, "user_id": user["user_id"], "label": label, "analyser": analyser.strip()[:80],
           "original_filename": (file.filename or "upload.csv")[:120], "storage_path": stored["path"], "size": len(raw),
           "mapping": m, "validation": val, "is_deleted": False, "created_at": now_iso()}
    await db.quality_datasets.insert_one(doc.copy())
    _cache[did] = (rec, val)
    doc.pop("storage_path")
    doc.pop("user_id")
    return doc


@router.get("/datasets")
async def list_datasets(user: dict = Depends(require_user)):
    docs = await db.quality_datasets.find({"user_id": user["user_id"], "is_deleted": False},
                                          {"_id": 0, "storage_path": 0, "user_id": 0}).sort("created_at", -1).to_list(200)
    return docs + [AACC]


@router.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str, user: dict = Depends(require_user)):
    r = await db.quality_datasets.update_one({"id": dataset_id, "user_id": user["user_id"], "is_deleted": False}, {"$set": {"is_deleted": True}})
    if not r.modified_count:
        raise HTTPException(404, "Dataset not found")
    _cache.pop(dataset_id, None)
    return {"ok": True}


@router.get("/settings")
async def get_settings(user: dict = Depends(require_user)):
    return await _settings(user["user_id"])


@router.put("/settings")
async def put_settings(body: Settings, user: dict = Depends(require_user)):
    data = body.model_dump()
    data["test_cutoffs"] = {k.strip()[:120]: v for k, v in data["test_cutoffs"].items() if k.strip() and 0 < v <= 10000}
    data["unit_names"] = {k.strip()[:80]: v for k, v in data["unit_names"].items() if k.strip() and (v["name"].strip() or v["department"].strip())}
    for v in data["unit_names"].values():
        v["name"], v["department"] = v["name"].strip(), v["department"].strip()
    await db.quality_settings.update_one({"user_id": user["user_id"]}, {"$set": data}, upsert=True)
    return data


async def _analysis(uid: str, dataset_id: str, filters: dict):
    ds = await _dataset(uid, dataset_id)
    rec, val = await _records(ds)
    settings = await _settings(uid)
    res = await asyncio.to_thread(q.analyze, rec, settings, {k: v for k, v in filters.items() if v})
    return ds, val, res


@router.post("/analyze")
async def analyze(body: AnalyzeBody, user: dict = Depends(require_user)):
    ds, val, res = await _analysis(user["user_id"], body.dataset_id, body.filters)
    return {"dataset": {k: ds.get(k) for k in ("id", "label", "original_filename", "analyser", "demo", "created_at")}, "validation": val, **res}


@router.post("/compare")
async def compare(body: CompareBody, user: dict = Depends(require_user)):
    if body.previous_id == body.current_id:
        raise HTTPException(422, "Choose two different datasets")
    a, b = await _dataset(user["user_id"], body.previous_id), await _dataset(user["user_id"], body.current_id)
    if a.get("demo") or b.get("demo"):
        raise HTTPException(422, "Compare two of your own uploaded periods")
    if a.get("analyser") and b.get("analyser") and a["analyser"].lower() != b["analyser"].lower():
        raise HTTPException(422, f"Periods use different analysers / HI methods ({a['analyser']} vs {b['analyser']}) and are not comparable")
    settings = await _settings(user["user_id"])
    (pr, _), (cr, _) = await _records(a), await _records(b)
    try:
        res = await asyncio.to_thread(q.compare, pr, cr, settings)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"previous": {"id": a["id"], "label": a["label"]}, "current": {"id": b["id"], "label": b["label"]}, **res}


@router.get("/report/{dataset_id}")
async def report(dataset_id: str, encounter_type: str = Query(""), specimen_type: str = Query(""), medical_service: str = Query(""),
                 user: dict = Depends(require_user)):
    ds, _val, res = await _analysis(user["user_id"], dataset_id,
                                    {"encounter_type": encounter_type, "specimen_type": specimen_type, "medical_service": medical_service})
    if res.get("empty"):
        raise HTTPException(422, "No specimens match these filters")
    pdf = await asyncio.to_thread(quality_report, res, ds)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="recollect-quality-report.pdf"'})
