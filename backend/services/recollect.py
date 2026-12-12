"""ReCollect AI: observed hemolysis, collector, pattern and redraw-cost analysis on specimen-level data."""
import io
import math
from functools import lru_cache

import numpy as np
import pandas as pd

from core.config import DATA_DIR

FIELDS = {
    "hemolysis_index": {"label": "Hemolysis index", "required": True, "aliases": ["hemolysis_index", "hi", "h_index", "hemolysis", "hil_h"]},
    "specimen_id": {"label": "Specimen ID", "required": True, "aliases": ["specimen_id", "specimen", "sample_id", "accession", "tube_id"]},
    "collector_id": {"label": "Collector ID", "aliases": ["collector_id", "collector", "phlebotomist", "drawn_by", "staff_id"]},
    "nursing_unit": {"label": "Nursing unit / department", "aliases": ["nursing_unit", "unit", "department", "ward", "location"]},
    "draw_site": {"label": "Draw site", "aliases": ["draw_site", "site", "collection_site", "venipuncture_site"]},
    "specimen_type": {"label": "Specimen type", "aliases": ["specimen_type", "sample_type", "tube_type"]},
    "encounter_type": {"label": "Encounter type", "aliases": ["encounter_type", "patient_class", "encounter", "visit_type"]},
    "collection_day": {"label": "Collection day", "aliases": ["collection_day", "day", "draw_day"]},
    "collection_time": {"label": "Collection time / hour", "aliases": ["collection_time", "time", "draw_time", "collection_hour", "hour"]},
    "redraw_threshold": {"label": "Redraw HI threshold (per row)", "aliases": ["hi_redraw_threshold", "redraw_threshold", "threshold"]},
}
DIMENSIONS = {"nursing_unit": "Nursing unit", "draw_site": "Draw site", "specimen_type": "Specimen type",
              "encounter_type": "Encounter type", "collection_day": "Collection day", "collection_hour": "Collection hour"}
FILTER_DIMS = ("encounter_type", "specimen_type", "nursing_unit")
MAX_UPLOAD_BYTES = 20 * 1024 * 1024


def _hour(series: pd.Series) -> pd.Series:
    s = series.astype(str).str.strip()
    hour = pd.to_numeric(s.str.extract(r"^(\d{1,2})")[0], errors="coerce")
    return hour.where((hour >= 0) & (hour <= 23))


def _clean_text(series: pd.Series) -> pd.Series:
    s = series.astype("string").str.strip()
    return s.mask(s.isin(["", "nan", "NaN", "None", "NULL"]))


def to_specimens(rows: pd.DataFrame) -> pd.DataFrame:
    """rows: standardized order/test-level frame -> one row per specimen (max HI; redraw if any test exceeds)."""
    df = rows.copy()
    df["hemolysis_index"] = pd.to_numeric(df["hemolysis_index"], errors="coerce")
    df = df[df["hemolysis_index"].notna()]
    for c in ("specimen_id", "collector_id", "nursing_unit", "draw_site", "specimen_type", "encounter_type"):
        df[c] = _clean_text(df[c]) if c in df else pd.NA
    if df["specimen_id"].isna().all():
        df["specimen_id"] = np.arange(len(df)).astype(str)
    df["specimen_id"] = df["specimen_id"].fillna(pd.Series(["row_" + str(i) for i in range(len(df))], index=df.index))
    df["collection_day"] = _clean_text(df["collection_day"]) if "collection_day" in df else pd.NA
    df["collection_hour"] = _hour(df["collection_time"]) if "collection_time" in df else np.nan
    thr = pd.to_numeric(df["redraw_threshold"], errors="coerce") if "redraw_threshold" in df else pd.Series(np.nan, index=df.index)
    df["has_threshold"] = thr.notna()
    df["exceeds"] = df["has_threshold"] & (df["hemolysis_index"] > thr)
    spec = df.groupby("specimen_id", sort=False).agg(
        hemolysis_index=("hemolysis_index", "max"), tests=("hemolysis_index", "size"),
        exceeds=("exceeds", "any"), has_threshold=("has_threshold", "any"),
        collector_id=("collector_id", "first"), nursing_unit=("nursing_unit", "first"), draw_site=("draw_site", "first"),
        specimen_type=("specimen_type", "first"), encounter_type=("encounter_type", "first"),
        collection_day=("collection_day", "first"), collection_hour=("collection_hour", "first"),
    ).reset_index()
    return spec


@lru_cache(maxsize=1)
def aacc_specimens() -> pd.DataFrame:
    raw = pd.read_csv(DATA_DIR / "hemolysis_index_results.csv",
                      usecols=["ORDERABLE", "NURSING_UNIT", "ENCOUNTER_TYPE", "SPECIMEN_ID", "SPECIMEN_TYPE", "COLLECTOR_ID",
                               "DRAW_SITE", "COLLECTION_DAY", "COLLECTION_TIME", "HEMOLYSIS_INDEX"])
    thr = pd.read_csv(DATA_DIR / "redraw_thresholds.csv")
    raw = raw.merge(thr, on="ORDERABLE", how="left")
    raw.columns = [c.lower() for c in raw.columns]
    raw = raw.rename(columns={"hi_redraw_threshold": "redraw_threshold"})
    return to_specimens(raw)


@lru_cache(maxsize=1)
def aacc_costs() -> dict:
    c = pd.read_csv(DATA_DIR / "redraw_costs.csv")
    return {str(r.ENCOUNTER_TYPE): float(r.REDRAW_COST) for r in c.itertuples()}


def aacc_meta() -> dict:
    raw_rows = sum(1 for _ in open(DATA_DIR / "hemolysis_index_results.csv")) - 1
    return {"name": "AACC Help with Hemolysis (demonstration dataset)", "test_rows": raw_rows,
            "thresholds": len(pd.read_csv(DATA_DIR / "redraw_thresholds.csv")), "costs": aacc_costs()}


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    if n == 0:
        return 0.0, 0.0
    p = k / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - m) / d, (c + m) / d


def classify(k: int, n: int, lab_rate: float, min_samples: int) -> str:
    if n < min_samples:
        return "Insufficient Data"
    low, _ = wilson(k, n)
    rate = k / n
    if low > lab_rate:
        return "Training Priority"
    if rate >= 1.5 * lab_rate and k >= 2:
        return "Further Review"
    return "Normal Observation"


def _group(spec: pd.DataFrame, col: str, lab_rate: float, min_samples: int) -> dict:
    sub = spec[spec[col].notna()]
    g = sub.groupby(col).agg(total=("hemolysed", "size"), hemolysed=("hemolysed", "sum"), redraw=("exceeds", "sum")).reset_index()
    rows = []
    for r in g.itertuples(index=False):
        key, n, k = getattr(r, col), int(r.total), int(r.hemolysed)
        low, high = wilson(k, n)
        rows.append({"category": str(int(key)) if col == "collection_hour" else str(key), "total": n, "hemolysed": k,
                     "rate": k / n, "ci_low": low, "ci_high": high, "redraw": int(r.redraw),
                     "flag": classify(k, n, lab_rate, min_samples)})
    if col in ("collection_hour", "collection_day"):
        rows.sort(key=lambda x: float(x["category"]) if x["category"].replace(".", "").isdigit() else 0)
    else:
        rows.sort(key=lambda x: -x["total"])
    return {"rows": rows, "missing": int(spec[col].isna().sum()), "available": bool(len(rows))}


def _sentence(kind: str, name: str, r: dict, lab_rate: float) -> str:
    who = f"Collector {name}" if kind == "collector" else f"{DIMENSIONS[kind]} {name}"
    return (f"{who} has a higher observed hemolysis rate ({r['rate'] * 100:.1f}%, {r['hemolysed']} of {r['total']} specimens) "
            f"than the laboratory average ({lab_rate * 100:.1f}%). Consider reviewing collection practices"
            + (" and providing refresher training." if kind == "collector" else " in this area."))


def analyze(spec: pd.DataFrame, cutoff: float, min_samples: int, filters: dict, cost_for) -> dict:
    for k, v in filters.items():
        if k in FILTER_DIMS and v:
            spec = spec[spec[k] == v]
    spec = spec.copy()
    spec["hemolysed"] = spec["hemolysis_index"] >= cutoff
    n = len(spec)
    k = int(spec["hemolysed"].sum())
    lab_rate = k / n if n else 0.0
    redraw = int(spec["exceeds"].sum())
    with_thr = int(spec["has_threshold"].sum())

    collectors = _group(spec, "collector_id", lab_rate, min_samples)
    patterns = {d: {"label": lbl, **_group(spec, d, lab_rate, min_samples)} for d, lbl in DIMENSIONS.items()}

    ev = spec[spec["exceeds"]].copy()
    ev["cost"] = ev["encounter_type"].map(lambda e: cost_for(e))
    cost_known = ev["cost"].notna()

    def cost_by(col):
        if ev.empty or ev[col].isna().all():
            return []
        g = ev[ev[col].notna()].groupby(col).agg(events=("cost", "size"), cost=("cost", lambda s: float(s.sum(min_count=1)) if s.notna().any() else None),
                                                   priced=("cost", "count")).reset_index()
        rows = [{"category": str(r[col]), "events": int(r["events"]), "priced": int(r["priced"]),
                 "cost": None if r["cost"] is None or (isinstance(r["cost"], float) and math.isnan(r["cost"])) else round(r["cost"], 2)}
                for _, r in g.iterrows()]
        return sorted(rows, key=lambda x: -(x["cost"] or 0))

    by_encounter = cost_by("encounter_type")
    for r in by_encounter:
        r["unit_cost"] = cost_for(r["category"])

    priorities = []
    for kind, block in [("collector", collectors), ("nursing_unit", patterns["nursing_unit"]), ("draw_site", patterns["draw_site"])]:
        flagged = [r for r in block["rows"] if r["flag"] == "Training Priority"]
        flagged.sort(key=lambda r: -r["ci_low"])
        for r in flagged:
            priorities.append({"kind": kind, "name": r["category"], "rate": r["rate"], "total": r["total"],
                               "hemolysed": r["hemolysed"], "text": _sentence(kind, r["category"], r, lab_rate)})

    options = {d: sorted(spec[d].dropna().astype(str).unique().tolist()) for d in FILTER_DIMS}
    return {
        "summary": {"specimens": n, "hemolysed": k, "rate": lab_rate, "redraw_specimens": redraw if with_thr else None,
                    "redraw_rate": redraw / with_thr if with_thr else None, "with_threshold": with_thr,
                    "potential_recollections": redraw if with_thr else None, "collectors": len(collectors["rows"]),
                    "missing_collector": collectors["missing"], "tests": int(spec["tests"].sum()),
                    "max_hi": float(spec["hemolysis_index"].max()) if n else None},
        "collectors": collectors,
        "patterns": patterns,
        "cost": {"events": len(ev), "priced_events": int(cost_known.sum()),
                 "total": round(float(ev.loc[cost_known, "cost"].sum()), 2) if cost_known.any() else None,
                 "by_encounter": by_encounter, "by_nursing_unit": cost_by("nursing_unit")[:20]},
        "priorities": priorities,
        "options": options,
        "params": {"cutoff": cutoff, "min_samples": min_samples, "filters": filters},
    }


def read_upload(raw: bytes) -> pd.DataFrame:
    try:
        return pd.read_csv(io.BytesIO(raw), dtype=str, keep_default_na=False)
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"Could not read CSV: {e}")


def suggest_mapping(columns: list[str]) -> dict:
    norm = {c: c.strip().lower().replace(" ", "_").replace("-", "_") for c in columns}
    out = {}
    for field, spec in FIELDS.items():
        out[field] = next((c for c in columns if norm[c] in spec["aliases"]), None)
    return out


def standardize(df: pd.DataFrame, mapping: dict) -> tuple[pd.DataFrame, dict]:
    for f in ("hemolysis_index", "specimen_id"):
        if not mapping.get(f) or mapping[f] not in df.columns:
            raise ValueError(f"Map a column to {FIELDS[f]['label']} — it is required.")
    used = {f: c for f, c in mapping.items() if f in FIELDS and c}
    missing_cols = [c for c in used.values() if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Mapped columns not found in file: {', '.join(missing_cols)}")
    out = pd.DataFrame({f: df[c] for f, c in used.items()})
    hi = pd.to_numeric(out["hemolysis_index"].replace("", np.nan), errors="coerce")
    blank = out["hemolysis_index"].astype(str).str.strip() == ""
    invalid = int((hi.isna() & ~blank).sum()) + int((hi < 0).sum())
    out.loc[hi < 0, "hemolysis_index"] = np.nan
    report = {"rows": len(df), "blank_hi": int(blank.sum()), "invalid_hi": invalid,
              "missing": {f: int((out[f].astype(str).str.strip() == "").sum()) for f in used if f != "hemolysis_index"},
              "mapped": used}
    return out, report
