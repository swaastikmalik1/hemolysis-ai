"""Feature schemas matching the trained pipelines (train_model.py / pre_analytical_model.py) and row validation."""
import math
import re
from functools import lru_cache

import numpy as np
import pandas as pd

from core.config import HEMO, PRE
from services import datasets

HEMO_FIELDS = [
    {"key": "PATIENT_AGE", "label": "Age", "kind": "number", "min": 0, "max": 120, "step": 1,
     "description": "Patient age in years. Ages above 89 are capped at 89, matching train_model.py."},
    {"key": "PATIENT_SEX", "label": "Sex", "kind": "category", "sensitive": True,
     "description": "Demographic attribute. Shown for transparency only; not interpreted as a cause."},
    {"key": "PATIENT_RACE", "label": "Race", "kind": "category", "sensitive": True, "allow_blank": True,
     "description": "Demographic attribute. Optional; blanks are imputed by the pipeline (most frequent)."},
    {"key": "NURSING_UNIT", "label": "Nursing Unit", "kind": "category",
     "description": "De-identified nursing unit code from the source dataset."},
    {"key": "ENCOUNTER_TYPE", "label": "Encounter Type", "kind": "category", "description": "Type of patient encounter."},
    {"key": "MEDICAL_SERVICE", "label": "Medical Service", "kind": "category", "description": "Ordering medical service."},
    {"key": "SPECIMEN_TYPE", "label": "Specimen Type", "kind": "category", "description": "Specimen type recorded for the order."},
    {"key": "COLLECTION_DAY", "label": "Collection Day", "kind": "integer", "min": 1, "max": 31, "step": 1,
     "description": "Day of the month (1-31) the specimen was collected, as encoded in prepared_data.csv."},
    {"key": "COLLECTION_TIME", "label": "Collection Hour", "kind": "integer", "min": 0, "max": 23, "step": 1,
     "description": "Hour of collection (0-23). CSV uploads may also use HH:MM or HH:MM:SS."},
]

PRE_FIELDS = [
    {"key": "needle_gauge", "label": "Needle Gauge", "kind": "category", "options": [21, 22, 23, 25],
     "description": "Needle gauge (higher number = smaller bore)."},
    {"key": "collection_method", "label": "Collection Method", "kind": "category", "description": "Device used for the draw."},
    {"key": "collection_site", "label": "Collection Site", "kind": "category", "description": "Anatomical draw site."},
    {"key": "tourniquet_time_min", "label": "Tourniquet Time (minutes)", "kind": "number", "min": 0, "max": 180, "step": 1,
     "description": "Tourniquet duration as encoded in the synthetic training dataset (0-180)."},
    {"key": "difficult_venipuncture", "label": "Difficult Venipuncture", "kind": "boolean", "options": [0, 1],
     "description": "Whether the draw was documented as difficult (0 = No, 1 = Yes)."},
    {"key": "collection_attempts", "label": "Collection Attempts", "kind": "category", "options": [1, 2, 3],
     "description": "Number of venipuncture attempts (1-3)."},
    {"key": "tube_fill", "label": "Tube Fill Level", "kind": "category", "description": "Whether the tube was adequately filled."},
    {"key": "transport_method", "label": "Transport Method", "kind": "category", "description": "How the sample reached the laboratory."},
    {"key": "processing_delay_min", "label": "Processing Delay (minutes)", "kind": "number", "min": 0, "max": 120, "step": 1,
     "description": "Minutes between collection and processing (0-120)."},
]

FIELDS = {HEMO: HEMO_FIELDS, PRE: PRE_FIELDS}
LABELS = {f["key"]: f["label"] for f in HEMO_FIELDS + PRE_FIELDS}
SENSITIVE = {f["key"] for f in HEMO_FIELDS if f.get("sensitive")}


@lru_cache(maxsize=2)
def schema(model_type: str) -> list[dict]:
    df = datasets.load(HEMO if model_type == HEMO else PRE)
    out = []
    for f in FIELDS[model_type]:
        f = dict(f)
        if f["kind"] == "category" and "options" not in f:
            f["options"] = sorted(df[f["key"]].dropna().astype(str).unique().tolist())
        out.append(f)
    return out


def _blank(v) -> bool:
    return v is None or (isinstance(v, float) and math.isnan(v)) or str(v).strip() == ""


def _parse_hour(v):
    s = str(v).strip()
    if re.fullmatch(r"\d{1,2}", s):
        h = int(s)
    elif re.fullmatch(r"\d{1,2}:\d{2}(:\d{2})?", s):
        h = int(s.split(":")[0])
    else:
        try:
            h = int(float(s))
        except ValueError:
            raise ValueError("must be an hour 0-23 or HH:MM")
    if not 0 <= h <= 23:
        raise ValueError("hour must be between 0 and 23")
    return h


def _parse_number(v, f, integer=False):
    s = str(v).strip()
    if f["key"] == "PATIENT_AGE" and s == ">89":
        return 89
    try:
        n = float(s)
    except ValueError:
        raise ValueError("must be numeric")
    if math.isnan(n) or math.isinf(n):
        raise ValueError("must be numeric")
    if integer and n != int(n):
        raise ValueError("must be a whole number")
    if n < f["min"] or n > f["max"]:
        raise ValueError(f"must be between {f['min']} and {f['max']}")
    if f["key"] == "PATIENT_AGE":
        n = min(n, 89)
    return int(n) if integer else float(n)


def validate_row(model_type: str, row: dict) -> tuple[dict, list[dict]]:
    """Return (clean_values, errors) for one record."""
    clean, errors = {}, []
    for f in schema(model_type):
        k, v = f["key"], row.get(f["key"])
        try:
            if _blank(v):
                if f.get("allow_blank"):
                    clean[k] = None
                    continue
                raise ValueError("is required")
            if k == "COLLECTION_TIME":
                clean[k] = _parse_hour(v)
            elif f["kind"] == "number":
                clean[k] = _parse_number(v, f)
            elif f["kind"] == "integer":
                clean[k] = _parse_number(v, f, integer=True)
            elif f["kind"] == "boolean":
                s = str(v).strip().lower()
                mapping = {"0": 0, "1": 1, "no": 0, "yes": 1, "false": 0, "true": 1, "0.0": 0, "1.0": 1}
                if s not in mapping:
                    raise ValueError("must be 0/1 or Yes/No")
                clean[k] = mapping[s]
            else:
                opts = f["options"]
                if isinstance(opts[0], int):
                    n = int(float(str(v).strip()))
                    if n not in opts:
                        raise ValueError(f"must be one of {opts}")
                    clean[k] = n
                else:
                    s = str(v).strip()
                    match = next((o for o in opts if o.lower() == s.lower()), None)
                    if match is None:
                        raise ValueError("is not a category seen in the training data")
                    clean[k] = match
        except (ValueError, TypeError) as exc:
            errors.append({"column": k, "value": "" if v is None else str(v), "error": f"{f['label']} {exc}"})
    return clean, errors


def to_frame(model_type: str, rows: list[dict], feature_order: list[str]) -> pd.DataFrame:
    df = pd.DataFrame(rows)[feature_order]
    if model_type == HEMO:
        df["PATIENT_AGE"] = df["PATIENT_AGE"].astype(float)
        df["COLLECTION_DAY"] = df["COLLECTION_DAY"].astype(int)
        df["COLLECTION_TIME"] = df["COLLECTION_TIME"].astype(int)
        df["PATIENT_RACE"] = df["PATIENT_RACE"].astype(object).where(df["PATIENT_RACE"].notna(), np.nan)
    else:
        for c in ("needle_gauge", "difficult_venipuncture", "collection_attempts"):
            df[c] = df[c].astype(int)
        for c in ("tourniquet_time_min", "processing_delay_min"):
            df[c] = df[c].astype(float)
    return df
