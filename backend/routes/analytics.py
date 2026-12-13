import asyncio

import pandas as pd
from fastapi import APIRouter, Depends

from clerk_auth import require_user
from core.config import HEMO, PRE
from core.db import db
from services import datasets, rules
from services.model_registry import registry

router = APIRouter(prefix="/api", dependencies=[Depends(require_user)])
CATS = ["Low", "Moderate", "High"]


async def _records(user_id: str, f: dict | None = None) -> list[dict]:
    q = {"user_id": user_id, **(f or {})}
    return await db.predictions.find(q, {"_id": 0, "user_id": 0, "explanation": 0, "ai_summary": 0}).sort("created_at", 1).to_list(50000)


def _dist(df):
    return [{"category": c, "count": int((df["risk_category"] == c).sum())} for c in CATS]


def _trend(df):
    if df.empty:
        return []
    d = df.assign(day=df["created_at"].str[:10]).groupby("day")
    out = d.agg(count=("id", "size"), avg_probability=("probability", "mean"), high=("risk_category", lambda s: int((s == "High").sum())))
    return [{"day": k, "count": int(r["count"]), "avg_probability": float(r["avg_probability"]), "high": int(r["high"])} for k, r in out.iterrows()]


def _by(df, col, order=None):
    if df.empty or col not in df.columns:
        return []
    g = df.groupby(col)
    rows = []
    for k, sub in g:
        rows.append({"category": str(k), "count": int(len(sub)), "avg_probability": float(sub["probability"].mean()),
                     **{c.lower(): int((sub["risk_category"] == c).sum()) for c in CATS}})
    if order:
        rows.sort(key=lambda r: order.index(r["category"]) if r["category"] in order else 99)
    else:
        rows.sort(key=lambda r: -r["count"])
    return rows[:20]


def _flatten(records):
    if not records:
        return pd.DataFrame(columns=["id", "created_at", "model_type", "probability", "risk_category", "review_status"])
    rows = [{**{k: r[k] for k in ("id", "created_at", "model_type", "probability", "risk_category", "review_status", "source")},
             **r["inputs"], "obs_ids": [o["id"] for o in r.get("observations", [])]} for r in records]
    return pd.DataFrame(rows)


def _factor_prevalence(pre):
    if pre.empty:
        return []
    out = []
    for rule in rules.RULE_CATALOG:
        mask = pre["obs_ids"].apply(lambda ids: rule["id"] in ids)
        n = int(mask.sum())
        out.append({"id": rule["id"], "label": rule["label"], "rule": rule["rule"], "count": n,
                    "share": n / len(pre), "avg_probability_with": float(pre.loc[mask, "probability"].mean()) if n else None,
                    "avg_probability_without": float(pre.loc[~mask, "probability"].mean()) if n < len(pre) else None})
    return sorted(out, key=lambda r: -r["count"])


@router.get("/overview")
async def overview(user: dict = Depends(require_user)):
    records = await _records(user["user_id"])
    df = _flatten(records)
    total = len(df)
    hemo, pre = df[df["model_type"] == HEMO], df[df["model_type"] == PRE]
    costs = datasets.redraw_costs()
    exposure = None
    if costs and not hemo.empty:
        flagged = hemo[hemo["risk_category"] == "High"]
        exposure = {"amount": float(sum(costs.get(e, 0) for e in flagged["ENCOUNTER_TYPE"])), "flagged": int(len(flagged)),
                    "source": "redraw_costs.csv (project file; currency as recorded in the dataset)"}
    recent = sorted(records, key=lambda r: r["created_at"], reverse=True)[:8]
    return {
        "total": total, "high": int((df["risk_category"] == "High").sum()), "moderate": int((df["risk_category"] == "Moderate").sum()),
        "low": int((df["risk_category"] == "Low").sum()), "avg_probability": float(df["probability"].mean()) if total else None,
        "flagged_for_review": int((df["review_status"] == "Pending review").sum()), "reviewed": int((df["review_status"] == "Reviewed").sum()),
        "recollection_indicator": float((df["risk_category"] == "High").mean()) if total else None,
        "by_model": {HEMO: int(len(hemo)), PRE: int(len(pre))},
        "comparison": [{"model_type": m, "total": int(len(g)), "high": int((g["risk_category"] == "High").sum()),
                        "moderate": int((g["risk_category"] == "Moderate").sum()), "low": int((g["risk_category"] == "Low").sum()),
                        "avg_probability": float(g["probability"].mean()) if len(g) else None} for m, g in ((HEMO, hemo), (PRE, pre))],
        "distribution": _dist(df), "trend": _trend(df), "by_specimen": _by(hemo, "SPECIMEN_TYPE"),
        "pre_factors": _factor_prevalence(pre), "redraw_exposure": exposure,
        "recent": [{k: r[k] for k in ("id", "created_at", "model_type", "probability", "risk_category", "review_status", "source")} for r in recent],
    }


@router.get("/analytics")
async def analytics(user: dict = Depends(require_user), model_type: str | None = None, date_from: str | None = None,
                    date_to: str | None = None, specimen_type: str | None = None, collection_method: str | None = None,
                    risk_category: str | None = None):
    f = {}
    if model_type:
        f["model_type"] = model_type
    if risk_category:
        f["risk_category"] = risk_category
    if specimen_type:
        f["inputs.SPECIMEN_TYPE"] = specimen_type
    if collection_method:
        f["inputs.collection_method"] = collection_method
    if date_from or date_to:
        f["created_at"] = {}
        if date_from:
            f["created_at"]["$gte"] = date_from
        if date_to:
            f["created_at"]["$lte"] = date_to + "T23:59:59.999999+00:00"
    df = _flatten(await _records(user["user_id"], f))
    hemo, pre = df[df["model_type"] == HEMO], df[df["model_type"] == PRE]
    if not pre.empty:
        pre = pre.assign(delay_bin=pd.cut(pre["processing_delay_min"], [0, 15, 30, 45, 60, 120], include_lowest=True).astype(str))
    importance = {m: (registry.models[m].global_shap or {}).get("importance") for m in (HEMO, PRE)}
    return {
        "total": int(len(df)), "hemolysis_count": int(len(hemo)), "pre_count": int(len(pre)),
        "distribution": _dist(df), "trend": _trend(df),
        "by_specimen": _by(hemo, "SPECIMEN_TYPE"), "by_nursing_unit": _by(hemo, "NURSING_UNIT"),
        "by_encounter": _by(hemo, "ENCOUNTER_TYPE"),
        "by_collection_method": _by(pre, "collection_method"), "by_transport": _by(pre, "transport_method"),
        "by_needle_gauge": _by(pre, "needle_gauge", ["21", "22", "23", "25"]),
        "by_attempts": _by(pre, "collection_attempts", ["1", "2", "3"]),
        "by_delay": _by(pre, "delay_bin") if not pre.empty else [],
        "feature_importance": importance,
    }


@router.get("/analytics/observed")
async def observed():
    return await asyncio.to_thread(datasets.observed_rates)
