
import pandas as pd
import joblib

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier

df = pd.read_csv("pre_analytical_hemolysis_data.csv")

features = [
    "needle_gauge",
    "collection_method",
    "collection_site",
    "tourniquet_time_min",
    "difficult_venipuncture",
    "collection_attempts",
    "tube_fill",
    "transport_method",
    "processing_delay_min"
]

target = "hemolysis_flag_simulated"

X = df[features]
y = df[target]

categorical = [
    "needle_gauge",
    "collection_method",
    "collection_site",
    "difficult_venipuncture",
    "collection_attempts",
    "tube_fill",
    "transport_method"
]

numerical = [
    "tourniquet_time_min",
    "processing_delay_min"
]

preprocessor = ColumnTransformer([
    ("cat", OneHotEncoder(handle_unknown="ignore"), categorical),
    ("num", "passthrough", numerical)
])

model = Pipeline([
    ("preprocessor", preprocessor),
    ("model", RandomForestClassifier(
        n_estimators=200,
        random_state=42,
        class_weight="balanced"
    ))
])

model.fit(X, y)

joblib.dump(model, "pre_analytical_model.pkl")

print("Pre-analytical model saved.")
