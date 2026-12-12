"""Training-dataset access for the Dataset Explorer and form options. Identifier columns are never exposed."""
import io
import threading
from functools import lru_cache

import numpy as np
import pandas as pd

from core.config import DATA_DIR, HEMO, PRE

DATASETS = {
    HEMO: {
        "key": HEMO,
        "name": "Prepared hemolysis dataset",
        "file": "prepared_data.csv",
        "origin": "Project dataset (dataset/prepared_data.csv) produced by prepare_data.py",
        "description": "Laboratory orders with hemolysis index results merged with test-specific redraw thresholds. "
                       "HEMOLYSIS_FLAG = 1 when HEMOLYSIS_INDEX exceeds HI_REDRAW_THRESHOLD.",
        "target": "HEMOLYSIS_FLAG",
        "synthetic": False,
    },
    PRE: {
        "key": PRE,
        "name": "Pre-analytical synthetic dataset",
        "file": "pre_analytical_hemolysis_data.csv",
        "origin": "Project dataset (pre_analytical_hemolysis_data.csv), data_origin = SYNTHETIC_NOT_CLINICAL",
        "description": "Simulated collection and handling parameters with a simulated hemolysis flag. Not clinical data.",
        "target": "hemolysis_flag_simulated",
        "synthetic": True,
    },
}

HIDDEN_COLUMNS = {"ORDER_ID", "PATIENT_ID", "SPECIMEN_ID", "COLLECTOR_ID"}
SENSITIVE_COLUMNS = {"PATIENT_SEX", "PATIENT_RACE"}
_lock = threading.Lock()


@lru_cache(maxsize=2)
def _load(key: str) -> pd.DataFrame:
    df = pd.read_csv(DATA_DIR / DATASETS[key]["file"], low_memory=False)
    if key == HEMO:
        df["PATIENT_AGE"] = df["PATIENT_AGE"].astype(str)
    return df


def load(key: str) -> pd.DataFrame:
    with _lock:
        return _load(key)


def visible_columns(key: str, include_sensitive: bool) -> list[str]:
    cols = [c for c in load(key).columns if c not in HIDDEN_COLUMNS]
    return cols if include_sensitive else [c for c in cols if c not in SENSITIVE_COLUMNS]


def meta(key: str) -> dict:
    df = load(key)
    d = DATASETS[key]
    return {**{k: d[k] for k in ("key", "name", "origin", "description", "target", "synthetic")},
            "rows": int(len(df)), "columns": len([c for c in df.columns if c not in HIDDEN_COLUMNS]),
            "hidden_identifier_columns": sorted(HIDDEN_COLUMNS & set(df.columns)),
            "sensitive_columns": sorted(SENSITIVE_COLUMNS & set(df.columns)),
            "positive_rate": float(df[d["target"]].mean())}


def _numeric(df: pd.DataFrame, key: str) -> pd.DataFrame:
    out = df.copy()
    if key == HEMO:
        out["PATIENT_AGE"] = pd.to_numeric(out["PATIENT_AGE"].replace(">89", "89"), errors="coerce")
        out["COLLECTION_HOUR"] = pd.to_datetime(out["COLLECTION_TIME"], format="%H:%M:%S", errors="coerce").dt.hour
    return out.select_dtypes(include=[np.number])


@lru_cache(maxsize=4)
def profile(key: str) -> dict:
    df = load(key)
    cols = [c for c in df.columns if c not in HIDDEN_COLUMNS]
    num = _numeric(df[cols], key)
    columns = []
    for c in cols:
        s = df[c]
        info = {"name": c, "dtype": str(num[c].dtype) if c in num.columns else "categorical",
                "missing": int(s.isna().sum()), "missing_pct": float(s.isna().mean() * 100),
                "unique": int(s.nunique(dropna=True)), "sensitive": c in SENSITIVE_COLUMNS}
        if c in num.columns and info["unique"] > 12:
            d = num[c].describe()
            info["summary"] = {k: (None if pd.isna(d[k]) else float(d[k])) for k in ("mean", "std", "min", "25%", "50%", "75%", "max")}
            counts, edges = np.histogram(num[c].dropna(), bins=20)
            info["histogram"] = [{"bin": f"{edges[i]:.0f}-{edges[i+1]:.0f}", "count": int(counts[i])} for i in range(len(counts))]
        else:
            vc = s.astype(str).where(s.notna(), "(missing)").value_counts().head(15)
            info["top_values"] = [{"value": str(k), "count": int(v)} for k, v in vc.items()]
        columns.append(info)
    corr_cols = [c for c in num.columns if num[c].nunique() > 1]
    corr = num[corr_cols].corr().round(3)
    return {"meta": meta(key), "columns": columns,
            "correlation": {"columns": corr_cols, "matrix": [[None if pd.isna(v) else float(v) for v in row] for row in corr.values]}}


def query(key: str, search: str = "", filters: dict | None = None, include_sensitive: bool = False) -> pd.DataFrame:
    df = load(key)
    cols = visible_columns(key, include_sensitive)
    view = df[cols]
    for col, val in (filters or {}).items():
        if col in cols and val != "":
            view = view[view[col].astype(str) == str(val)]
    if search:
        mask = np.zeros(len(view), dtype=bool)
        for c in view.columns:
            if view[c].dtype == object or str(view[c].dtype).startswith("str"):
                mask |= view[c].astype(str).str.contains(search, case=False, na=False, regex=False).values
            else:
                mask |= (view[c].astype(str) == search).values
        view = view[mask]
    return view


def page(key: str, page_no: int, size: int, **kw) -> dict:
    view = query(key, **kw)
    start = (page_no - 1) * size
    chunk = view.iloc[start:start + size].replace({np.nan: None})
    return {"total": int(len(view)), "page": page_no, "page_size": size, "columns": list(view.columns),
            "rows": chunk.to_dict(orient="records")}


def export_csv(key: str, limit: int = 50000, **kw) -> str:
    buf = io.StringIO()
    query(key, **kw).head(limit).to_csv(buf, index=False)
    return buf.getvalue()


@lru_cache(maxsize=1)
def observed_rates() -> dict:
    """Observed (label) hemolysis rates by category in each training dataset — associations, not causes."""
    out = {}
    h = load(HEMO)
    for c in ("SPECIMEN_TYPE", "ENCOUNTER_TYPE", "MEDICAL_SERVICE", "NURSING_UNIT"):
        g = h.groupby(c)["HEMOLYSIS_FLAG"].agg(["mean", "count"]).reset_index()
        g = g[g["count"] >= 30].sort_values("mean", ascending=False).head(15)
        out[c] = [{"category": str(r[c]), "rate": float(r["mean"]), "n": int(r["count"])} for _, r in g.iterrows()]
    p = load(PRE)
    for c in ("needle_gauge", "collection_method", "collection_site", "collection_attempts", "tube_fill", "transport_method", "difficult_venipuncture"):
        g = p.groupby(c)["hemolysis_flag_simulated"].agg(["mean", "count"]).reset_index()
        out[c] = [{"category": str(r[c]), "rate": float(r["mean"]), "n": int(r["count"])} for _, r in g.iterrows()]
    bins = pd.cut(p["processing_delay_min"], [0, 15, 30, 45, 60, 120], include_lowest=True)
    g = p.groupby(bins, observed=True)["hemolysis_flag_simulated"].agg(["mean", "count"])
    out["processing_delay_min"] = [{"category": f"{int(i.left)}-{int(i.right)} min", "rate": float(r["mean"]), "n": int(r["count"])} for i, r in g.iterrows()]
    return out


@lru_cache(maxsize=1)
def redraw_costs() -> dict:
    try:
        df = pd.read_csv(DATA_DIR / "redraw_costs.csv")
        return {str(r["ENCOUNTER_TYPE"]): float(r["REDRAW_COST"]) for _, r in df.iterrows()}
    except FileNotFoundError:
        return {}


def project_analysis_files() -> dict:
    """User's own offline analysis outputs (risk_factor_importance.csv etc.), surfaced read-only."""
    out = {}
    for name in ("risk_factor_importance", "specimen_type_risk_analysis", "encounter_type_risk_analysis",
                 "collection_time_risk", "age_risk_analysis"):
        path = DATA_DIR / f"{name}.csv"
        if path.exists():
            out[name] = pd.read_csv(path).replace({np.nan: None}).to_dict(orient="records")
    return out
