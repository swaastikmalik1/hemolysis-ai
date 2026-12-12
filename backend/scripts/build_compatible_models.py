"""Rebuilds runtime-compatible artifacts using the project's own train_model.py / pre_analytical_model.py logic.
Original artifacts in artifacts/original are never modified."""
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (accuracy_score, average_precision_score, confusion_matrix, f1_score,
                             precision_recall_curve, precision_score, recall_score, roc_auc_score, roc_curve)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BASE = Path(__file__).resolve().parent.parent
OUT = BASE / "artifacts" / "compatible"
OUT.mkdir(parents=True, exist_ok=True)


def curve_points(x, y, n=120):
    idx = np.linspace(0, len(x) - 1, min(n, len(x))).astype(int)
    return [{"x": float(x[i]), "y": float(y[i])} for i in idx]


def metrics_at(y, p, thr):
    pred = (p >= thr).astype(int)
    cm = confusion_matrix(y, pred, labels=[0, 1]).tolist()
    return {
        "threshold": float(thr),
        "accuracy": float(accuracy_score(y, pred)),
        "precision": float(precision_score(y, pred, zero_division=0)),
        "recall": float(recall_score(y, pred, zero_division=0)),
        "f1": float(f1_score(y, pred, zero_division=0)),
        "confusion_matrix": cm,
    }


def build_hemolysis():
    df = pd.read_csv(BASE / "data" / "prepared_data.csv")
    df = df.dropna(subset=["HEMOLYSIS_FLAG", "PATIENT_ID"]).copy()
    y = df["HEMOLYSIS_FLAG"].astype(int)
    features = ["PATIENT_AGE", "PATIENT_SEX", "PATIENT_RACE", "NURSING_UNIT", "ENCOUNTER_TYPE",
                "MEDICAL_SERVICE", "SPECIMEN_TYPE", "COLLECTION_DAY", "COLLECTION_TIME"]
    X = df[features].copy()
    X["PATIENT_AGE"] = pd.to_numeric(X["PATIENT_AGE"].replace(">89", "89"), errors="coerce")
    X["COLLECTION_TIME"] = pd.to_datetime(X["COLLECTION_TIME"], format="%H:%M:%S", errors="coerce").dt.hour
    cat = ["PATIENT_SEX", "PATIENT_RACE", "NURSING_UNIT", "ENCOUNTER_TYPE", "MEDICAL_SERVICE", "SPECIMEN_TYPE", "COLLECTION_DAY"]
    num = ["PATIENT_AGE", "COLLECTION_TIME"]
    pre = ColumnTransformer([
        ("num", Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]), num),
        ("cat", Pipeline([("imputer", SimpleImputer(strategy="most_frequent")), ("encoder", OneHotEncoder(handle_unknown="ignore"))]), cat),
    ])
    pipe = Pipeline([("preprocessor", pre), ("model", RandomForestClassifier(
        n_estimators=300, class_weight="balanced", random_state=42, n_jobs=-1, min_samples_leaf=5))])
    tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42).split(X, y, groups=df["PATIENT_ID"]))
    pipe.fit(X.iloc[tr], y.iloc[tr])
    p = pipe.predict_proba(X.iloc[te])[:, 1]
    yt = y.iloc[te].values
    prec, rec, thr = precision_recall_curve(yt, p)
    f1s = 2 * prec[:-1] * rec[:-1] / (prec[:-1] + rec[:-1] + 1e-10)
    best_thr = float(thr[int(np.argmax(f1s))])
    original_thr = float((BASE / "artifacts" / "original" / "threshold.txt").read_text().strip())
    fpr, tpr, _ = roc_curve(yt, p)
    joblib.dump(pipe, OUT / "hemolysis_model.joblib", compress=3)
    (OUT / "hemolysis_threshold_recomputed.txt").write_text(str(best_thr))
    return {
        "split": "GroupShuffleSplit by PATIENT_ID (test_size=0.2, random_state=42), same as train_model.py",
        "train_records": int(len(tr)), "test_records": int(len(te)),
        "train_positives": int(y.iloc[tr].sum()), "test_positives": int(yt.sum()),
        "patient_overlap": int(len(set(df["PATIENT_ID"].iloc[tr]) & set(df["PATIENT_ID"].iloc[te]))),
        "roc_auc": float(roc_auc_score(yt, p)), "pr_auc": float(average_precision_score(yt, p)),
        "prevalence": float(yt.mean()),
        "original_threshold": original_thr, "recomputed_threshold": best_thr,
        "at_original_threshold": metrics_at(yt, p, original_thr),
        "at_recomputed_threshold": metrics_at(yt, p, best_thr),
        "pr_curve": curve_points(rec, prec), "roc_curve": curve_points(fpr, tpr),
    }


def build_pre():
    df = pd.read_csv(BASE / "data" / "pre_analytical_hemolysis_data.csv")
    features = ["needle_gauge", "collection_method", "collection_site", "tourniquet_time_min", "difficult_venipuncture",
                "collection_attempts", "tube_fill", "transport_method", "processing_delay_min"]
    cat = ["needle_gauge", "collection_method", "collection_site", "difficult_venipuncture", "collection_attempts", "tube_fill", "transport_method"]
    num = ["tourniquet_time_min", "processing_delay_min"]
    pre = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore"), cat), ("num", "passthrough", num)])
    pipe = Pipeline([("preprocessor", pre), ("model", RandomForestClassifier(n_estimators=200, random_state=42, class_weight="balanced"))])
    pipe.fit(df[features], df["hemolysis_flag_simulated"])
    joblib.dump(pipe, OUT / "pre_analytical_model.joblib", compress=3)
    return {"note": "pre_analytical_model.py trains on all 5,000 synthetic rows with no held-out split; independent evaluation is unavailable."}


if __name__ == "__main__":
    hemo = build_hemolysis()
    pre = build_pre()
    meta = {"built_at": datetime.now(timezone.utc).isoformat(), "sklearn_version": sklearn.__version__,
            "hemolysis": hemo, "pre_analytical": pre}
    (OUT / "build_metadata.json").write_text(json.dumps(meta, indent=2))
    print(json.dumps({k: v for k, v in hemo.items() if k not in ("pr_curve", "roc_curve")}, indent=2))
    import runpy
    runpy.run_path(str(Path(__file__).with_name("train_pre_monotonic.py")), run_name="__main__")
