"""ReCollect AI (Model A): hospital hemolysis quality analytics on uploaded laboratory records."""
import io
import math

import numpy as np
import pandas as pd

from core.config import DATA_DIR

FIELDS = {
    "specimen_id": ("Specimen ID", True, ["specimen_id", "specimen", "sample_id", "sample", "accession", "accession_no"]),
    "hemolysis_index": ("Hemolysis index", True, ["hemolysis_index", "hi", "h_index", "hemolysis", "hil_h", "hi_value"]),
    "department": ("Department", False, ["department", "dept", "hospital_department"]),
    "nursing_unit": ("Nursing unit / ward", False, ["nursing_unit", "unit", "ward", "location", "unit_code"]),
    "medical_service": ("Medical service", False, ["medical_service", "service", "specialty", "speciality"]),
    "encounter_type": ("Encounter type", False, ["encounter_type", "patient_class", "encounter", "visit_type"]),
    "orderable": ("Orderable / test", False, ["orderable", "test", "test_name", "test_code", "analyte"]),
    "specimen_type": ("Specimen type", False, ["specimen_type", "sample_type", "tube_type"]),
    "collector_id": ("Collector ID", False, ["collector_id", "collector", "phlebotomist", "drawn_by"]),
    "collection_day": ("Collection day", False, ["collection_day", "day", "draw_day", "collection_date"]),
    "collection_time": ("Collection time", False, ["collection_time", "time", "draw_time", "collection_hour"]),
}
OPTIONAL = [f for f, v in FIELDS.items() if not v[1]]
NULLS = ["", "nan", "NaN", "NULL", "null", "None", "NA", "N/A", "n/a", "-"]
BANDS = [(0, 25, "0–24"), (25, 50, "25–49"), (50, 100, "50–99"), (100, 200, "100–199"), (200, math.inf, "≥200")]
MAX_UPLOAD_BYTES = 20 * 1024 * 1024
AACC_ID = "aacc-demo"
AACC_COLS = ["SPECIMEN_ID", "HEMOLYSIS_INDEX", "NURSING_UNIT", "MEDICAL_SERVICE", "ENCOUNTER_TYPE", "ORDERABLE",
             "SPECIMEN_TYPE", "COLLECTOR_ID", "COLLECTION_DAY", "COLLECTION_TIME"]


# ---------- ingest ----------
def read_csv(raw: bytes) -> pd.DataFrame:
    try:
        return pd.read_csv(io.BytesIO(raw), dtype=str, keep_default_na=False)
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"Could not read CSV: {e}")


def suggest_mapping(columns: list[str]) -> dict:
    norm = {c: c.strip().lower().replace(" ", "_").replace("-", "_") for c in columns}
    return {f: next((c for c in columns if norm[c] in v[2]), None) for f, v in FIELDS.items()}


def _hour(s: pd.Series) -> pd.Series:
    m = s.astype(str).str.strip().str.extract(r"(?:^|\s|T)(\d{1,2})(?::\d{2})?(?::\d{2})?\s*([AaPp][Mm])?\s*$")
    h = pd.to_numeric(m[0], errors="coerce")
    ap = m[1].str.lower()
    h = h.where(~((ap == "pm") & (h < 12)), h + 12)
    h = h.where(~((ap == "am") & (h == 12)), 0)
    return h.where((h >= 0) & (h <= 23))


def standardize(df: pd.DataFrame, mapping: dict) -> tuple[pd.DataFrame, dict]:
    for f, (label, required, _a) in FIELDS.items():
        if required and not mapping.get(f):
            raise ValueError(f"Map a column to {label} — it is required.")
    used = {f: c for f, c in mapping.items() if f in FIELDS and c}
    absent = [c for c in used.values() if c not in df.columns]
    if absent:
        raise ValueError(f"Mapped columns not found in file: {', '.join(absent)}")
    out = pd.DataFrame({f: df[c].astype(str).str.strip() for f, c in used.items()})
    out = out.mask(out.isin(NULLS))
    total = len(out)
    dup = out.duplicated(keep="first")
    out = out[~dup]
    no_spec = out["specimen_id"].isna()
    hi = pd.to_numeric(out["hemolysis_index"], errors="coerce")
    no_hi = out["hemolysis_index"].isna() & ~no_spec
    bad_hi = out["hemolysis_index"].notna() & (hi.isna() | (hi < 0)) & ~no_spec
    keep = ~no_spec & ~no_hi & ~bad_hi
    rec = out[keep].copy()
    rec["hemolysis_index"] = hi[keep]
    for f in OPTIONAL:
        if f not in rec:
            rec[f] = np.nan
    rec["collection_hour"] = _hour(rec["collection_time"]) if rec["collection_time"].notna().any() else np.nan
    conflicting = rec.groupby("specimen_id")["hemolysis_index"].nunique()
    validation = {
        "total_records": total, "accepted_records": int(keep.sum()), "excluded_records": total - int(keep.sum()),
        "duplicate_records": int(dup.sum()), "missing_specimen_id": int(no_spec.sum()),
        "missing_hi": int(no_hi.sum()), "invalid_hi": int(bad_hi.sum()),
        "unique_specimens": int(rec["specimen_id"].nunique()),
        "specimens_with_multiple_hi": int((conflicting > 1).sum()),
        "missing": {f: int(rec[f].isna().sum()) for f in used if f in OPTIONAL},
        "mapped": used,
    }
    return rec, validation


def load_aacc() -> tuple[pd.DataFrame, dict]:
    df = pd.read_csv(DATA_DIR / "hemolysis_index_results.csv", usecols=AACC_COLS, dtype=str, keep_default_na=False)
    return standardize(df, suggest_mapping(list(df.columns)))


# ---------- statistics ----------
def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    if n == 0:
        return 0.0, 0.0
    p = k / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return max(0.0, (c - m) / d), min(1.0, (c + m) / d)


def mean_ci(s: pd.Series) -> tuple[float, float, float]:
    m = float(s.mean())
    if len(s) < 2:
        return m, m, m
    h = 1.96 * float(s.std(ddof=1)) / math.sqrt(len(s))
    return m, m - h, m + h


def _status(n: int, low: float, high: float, ref: float, min_n: int) -> str:
    if n < min_n:
        return "Too few specimens"
    if low > ref:
        return "Higher than hospital average"
    if high < ref:
        return "Lower than hospital average"
    return "Similar to hospital average"


def _stats(g: pd.DataFrame, use_rate: bool, ref: float, min_n: int) -> dict:
    n = len(g)
    mean, mlo, mhi = mean_ci(g["hemolysis_index"])
    row = {"specimens": n, "mean_hi": mean, "mean_ci": [mlo, mhi], "median_hi": float(g["hemolysis_index"].median()),
           "assessable": None, "positive": None, "rate": None, "rate_ci": None}
    if use_rate:
        a, k = int(g["assessable"].sum()), int(g["positive"].sum())
        lo, hi = wilson(k, a)
        row.update(assessable=a, positive=k, rate=k / a if a else None, rate_ci=[lo, hi])
        row["status"] = _status(a, lo, hi, ref, min_n) if a else "No applicable cutoff"
    else:
        row["status"] = _status(n, mlo, mhi, ref, min_n)
    return row


# ---------- analysis ----------
def apply_cutoffs(rec: pd.DataFrame, settings: dict) -> pd.DataFrame:
    rec = rec.copy()
    tests = {str(k): float(v) for k, v in (settings.get("test_cutoffs") or {}).items()}
    glob = settings.get("global_cutoff")
    cut = rec["orderable"].map(tests) if tests else pd.Series(np.nan, index=rec.index)
    if glob is not None:
        cut = cut.fillna(float(glob))
    rec["cutoff"] = cut
    rec["assessable"] = cut.notna()
    rec["positive"] = rec["assessable"] & (rec["hemolysis_index"] >= cut)
    return rec


def to_specimens(rec: pd.DataFrame) -> pd.DataFrame:
    cols = ["department", "nursing_unit", "medical_service", "encounter_type", "specimen_type", "collector_id",
            "collection_day", "collection_hour"]
    agg = {"hemolysis_index": "max", "assessable": "any", "positive": "any", **{c: "first" for c in cols}}
    spec = rec.groupby("specimen_id", sort=False).agg(agg)
    spec["tests"] = rec.groupby("specimen_id", sort=False).size()
    return spec.reset_index()


def _department(spec: pd.DataFrame, rec_has_dept: bool, unit_names: dict) -> tuple[pd.Series, str]:
    mapped = {k: v.get("department") for k, v in unit_names.items() if v.get("department")}
    if rec_has_dept:
        if mapped:
            return spec["department"].fillna(spec["nursing_unit"].map(mapped)), "Department column, with your unit mapping for blank rows"
        return spec["department"], "Department column in the uploaded file"
    if mapped:
        return spec["nursing_unit"].map(mapped), "Your nursing unit → department mapping"
    return spec["encounter_type"], "Encounter type (no department column mapped)"


def _groups(spec: pd.DataFrame, col: str, use_rate: bool, ref: float, min_n: int, names: dict | None = None) -> dict:
    sub = spec[spec[col].notna()]
    rows = []
    for key, g in sub.groupby(col):
        code = str(int(key)) if col == "collection_hour" else str(key)
        rows.append({"code": code, "name": (names or {}).get(code) or code, **_stats(g, use_rate, ref, min_n)})
    rows.sort(key=lambda r: -r["specimens"])
    return {"rows": rows, "missing": int(spec[col].isna().sum())}


def _bands(s: pd.Series) -> list[dict]:
    n = len(s)
    return [{"band": lbl, "count": int(((s >= lo) & (s < hi)).sum()), "share": float(((s >= lo) & (s < hi)).sum() / n) if n else 0.0}
            for lo, hi, lbl in BANDS]


def _tests(rec: pd.DataFrame, use_rate: bool, min_n: int) -> list[dict]:
    if rec["orderable"].isna().all():
        return []
    ref_rate = rec.loc[rec["assessable"], "positive"].mean() if use_rate else None
    ref_mean = float(rec["hemolysis_index"].mean())
    rows = []
    for key, g in rec[rec["orderable"].notna()].groupby("orderable"):
        n = len(g)
        mean, mlo, mhi = mean_ci(g["hemolysis_index"])
        a, k = int(g["assessable"].sum()), int(g["positive"].sum())
        cut = g["cutoff"].dropna().unique()
        row = {"name": str(key), "results": n, "mean_hi": mean, "median_hi": float(g["hemolysis_index"].median()),
               "cutoff": float(cut[0]) if len(cut) == 1 else None, "assessable": a,
               "positive": k if a else None, "rate": k / a if a else None}
        if use_rate and a:
            lo, hi = wilson(k, a)
            row["status"] = _status(a, lo, hi, ref_rate, min_n)
        else:
            row["status"] = _status(n, mlo, mhi, ref_mean, min_n)
        rows.append(row)
    return sorted(rows, key=lambda r: (r["results"] < min_n, -r["mean_hi"]))


KIND_LABEL = {"department": "Department", "nursing_unit": "Nursing unit", "medical_service": "Medical service",
              "encounter_type": "Encounter type"}
KIND_NOUN = {"department": "department", "nursing_unit": "nursing unit", "medical_service": "medical service",
             "encounter_type": "encounter type"}


def _findings(sections: dict, overall: dict, use_rate: bool, skip: set) -> list[dict]:
    out = []
    for kind, block in sections.items():
        if kind in skip:
            continue
        for r in block["rows"]:
            if r["status"] != "Higher than hospital average":
                continue
            area = f"{KIND_LABEL[kind]} {r['name']}" if kind != "department" else r["name"]
            if use_rate:
                text = f"{area} has a higher observed hemolysis rate than the hospital average."
                ev = (f"{r['positive']:,} of {r['assessable']:,} specimens hemolysis-positive ({r['rate'] * 100:.1f}%, "
                      f"95% CI {r['rate_ci'][0] * 100:.1f}–{r['rate_ci'][1] * 100:.1f}%) vs hospital average {overall['rate'] * 100:.1f}%.")
                gap = r["rate"] - overall["rate"]
            else:
                text = f"{area} has a higher average hemolysis index than the hospital average."
                ev = (f"Average HI {r['mean_hi']:.1f} (95% CI {r['mean_ci'][0]:.1f}–{r['mean_ci'][1]:.1f}) across "
                      f"{r['specimens']:,} specimens vs hospital average {overall['mean_hi']:.1f}.")
                gap = r["mean_hi"] - overall["mean_hi"]
            out.append({"kind": kind, "area": area, "finding": text, "evidence": ev, "gap": gap,
                        "suggested": f"The hospital quality team should review the relevant laboratory workflow and investigate "
                                     f"why this {KIND_NOUN[kind]} has higher observed hemolysis."})
    return sorted(out, key=lambda f: -f["gap"])


def _overall(spec: pd.DataFrame, use_rate: bool) -> dict:
    mean, lo, hi = mean_ci(spec["hemolysis_index"]) if len(spec) else (0.0, 0.0, 0.0)
    o = {"specimens": len(spec), "mean_hi": mean, "mean_ci": [lo, hi],
         "median_hi": float(spec["hemolysis_index"].median()) if len(spec) else None,
         "positive": None, "assessable": None, "rate": None, "rate_ci": None}
    if use_rate:
        a, k = int(spec["assessable"].sum()), int(spec["positive"].sum())
        o.update(positive=k, assessable=a, rate=k / a if a else None, rate_ci=list(wilson(k, a)))
    return o


def prepare(rec: pd.DataFrame, settings: dict, filters: dict) -> tuple[pd.DataFrame, pd.DataFrame, bool]:
    for k in ("encounter_type", "specimen_type", "medical_service"):
        if filters.get(k):
            rec = rec[rec[k] == filters[k]]
    rec = apply_cutoffs(rec, settings)
    use_rate = bool(rec["assessable"].any())
    return rec, to_specimens(rec), use_rate


def analyze(rec_all: pd.DataFrame, settings: dict, filters: dict) -> dict:
    min_n = int(settings.get("min_specimens") or 30)
    unit_names = settings.get("unit_names") or {}
    options = {k: sorted(rec_all[k].dropna().astype(str).unique().tolist()) for k in ("encounter_type", "specimen_type", "medical_service")}
    rec, spec, use_rate = prepare(rec_all, settings, filters)
    overall = _overall(spec, use_rate)
    if not len(spec):
        return {"overall": overall, "use_rate": use_rate, "empty": True, "options": options}
    ref = overall["rate"] if use_rate and overall["rate"] is not None else overall["mean_hi"]
    has_dept = bool(rec_all["department"].notna().any())
    spec["department"], dept_source = _department(spec, has_dept, unit_names)
    names = {k: v.get("name") for k, v in unit_names.items() if v.get("name")}
    sections = {
        "department": _groups(spec, "department", use_rate, ref, min_n),
        "nursing_unit": _groups(spec, "nursing_unit", use_rate, ref, min_n, names),
        "medical_service": _groups(spec, "medical_service", use_rate, ref, min_n),
        "encounter_type": _groups(spec, "encounter_type", use_rate, ref, min_n),
    }
    for r in sections["encounter_type"]["rows"]:
        r["bands"] = _bands(spec.loc[spec["encounter_type"] == r["code"], "hemolysis_index"])
    skip = {"encounter_type"} if dept_source.startswith("Encounter") else set()
    return {
        "use_rate": use_rate, "empty": False, "overall": overall, "overall_bands": _bands(spec["hemolysis_index"]),
        "test_records": len(rec), "department_source": dept_source,
        "unit_codes": sorted(spec["nursing_unit"].dropna().astype(str).unique().tolist()),
        "orderables": sorted(rec_all["orderable"].dropna().astype(str).unique().tolist()),
        **sections, "tests": _tests(rec, use_rate, min_n),
        "findings": _findings(sections, overall, use_rate, skip),
        "options": options, "settings": {"min_specimens": min_n, "global_cutoff": settings.get("global_cutoff"),
                                          "test_cutoffs": settings.get("test_cutoffs") or {}},
        "filters": filters,
    }


# ---------- period comparison ----------
def _change(prev: dict, curr: dict, use_rate: bool, min_n: int) -> dict:
    key_n = "assessable" if use_rate else "specimens"
    n1, n2 = prev.get(key_n) or 0, curr.get(key_n) or 0
    row = {"prev_n": n1, "curr_n": n2}
    if use_rate:
        p1, p2 = prev.get("rate"), curr.get("rate")
        row.update(prev=p1, curr=p2)
        if n1 < min_n or n2 < min_n or p1 is None or p2 is None:
            return {**row, "diff": None, "ci": None, "status": "Too few specimens"}
        se = math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2)
    else:
        p1, p2 = prev["mean_hi"], curr["mean_hi"]
        row.update(prev=p1, curr=p2)
        if n1 < min_n or n2 < min_n:
            return {**row, "diff": None, "ci": None, "status": "Too few specimens"}
        se = math.sqrt(((prev["mean_ci"][1] - p1) / 1.96) ** 2 + ((curr["mean_ci"][1] - p2) / 1.96) ** 2)
    d = p2 - p1
    lo, hi = d - 1.96 * se, d + 1.96 * se
    status = "Improved" if hi < 0 else "Worsened" if lo > 0 else "No clear change"
    return {**row, "diff": d, "ci": [lo, hi], "status": status}


def compare(prev_rec: pd.DataFrame, curr_rec: pd.DataFrame, settings: dict) -> dict:
    min_n = int(settings.get("min_specimens") or 30)
    unit_names = settings.get("unit_names") or {}
    _, ps, pr = prepare(prev_rec, settings, {})
    _, cs, cr = prepare(curr_rec, settings, {})
    use_rate = pr and cr
    po, co = _overall(ps, use_rate), _overall(cs, use_rate)
    ps["department"], src = _department(ps, bool(prev_rec["department"].notna().any()), unit_names)
    cs["department"], src2 = _department(cs, bool(curr_rec["department"].notna().any()), unit_names)
    if src != src2:
        raise ValueError(f"The periods define departments differently ({src} vs {src2}) and are not comparable")
    rows = []
    for name in sorted(set(ps["department"].dropna()) & set(cs["department"].dropna())):
        a = _stats(ps[ps["department"] == name], use_rate, 0, min_n)
        b = _stats(cs[cs["department"] == name], use_rate, 0, min_n)
        rows.append({"name": str(name), **_change(a, b, use_rate, min_n)})
    rows.sort(key=lambda r: -(r["curr_n"]))
    return {"use_rate": use_rate, "overall": _change(po, co, use_rate, min_n), "departments": rows,
            "department_source": src, "min_specimens": min_n}
