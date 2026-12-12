"""Retrains Model B exactly like pre_analytical_model.py, adding one change: predicted risk can only rise
as processing_delay_min increases (monotonic constraint). Other artifacts are never modified."""
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE = Path(__file__).resolve().parent.parent
FEATURES = ["needle_gauge", "collection_method", "collection_site", "tourniquet_time_min", "difficult_venipuncture",
            "collection_attempts", "tube_fill", "transport_method", "processing_delay_min"]
CAT = ["needle_gauge", "collection_method", "collection_site", "difficult_venipuncture", "collection_attempts", "tube_fill", "transport_method"]
NUM = ["tourniquet_time_min", "processing_delay_min"]

if __name__ == "__main__":
    df = pd.read_csv(BASE / "data" / "pre_analytical_hemolysis_data.csv")
    pre = ColumnTransformer([("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CAT), ("num", "passthrough", NUM)])
    pre.fit(df[FEATURES])
    names = list(pre.get_feature_names_out())
    cst = [1 if n.endswith("processing_delay_min") else 0 for n in names]
    pipe = Pipeline([("preprocessor", pre), ("model", RandomForestClassifier(
        n_estimators=200, random_state=42, class_weight="balanced", monotonic_cst=cst))])
    pipe.fit(df[FEATURES], df["hemolysis_flag_simulated"])
    joblib.dump(pipe, BASE / "artifacts" / "compatible" / "pre_analytical_model_monotonic.joblib", compress=3)
    base = dict(needle_gauge=22, collection_method="Straight needle", collection_site="Antecubital", tourniquet_time_min=1,
                difficult_venipuncture=0, collection_attempts=1, tube_fill="Adequate", transport_method="Manual")
    for d in (0, 15, 30, 60, 90, 120):
        print(d, round(pipe.predict_proba(pd.DataFrame([{**base, "processing_delay_min": d}])[FEATURES])[0, 1], 3))
