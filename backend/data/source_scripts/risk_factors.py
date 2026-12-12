
import pandas as pd
import joblib

from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split

# Load dataset
df = pd.read_csv("dataset/prepared_data.csv")
df = df.dropna(subset=["HEMOLYSIS_FLAG"])

# Target
y = df["HEMOLYSIS_FLAG"]

# Features
features = [
    "PATIENT_AGE",
    "PATIENT_SEX",
    "PATIENT_RACE",
    "NURSING_UNIT",
    "ENCOUNTER_TYPE",
    "MEDICAL_SERVICE",
    "SPECIMEN_TYPE",
    "COLLECTION_DAY",
    "COLLECTION_TIME"
]

X = df[features].copy()

X["PATIENT_AGE"] = X["PATIENT_AGE"].replace(">89", "89")
X["PATIENT_AGE"] = pd.to_numeric(
    X["PATIENT_AGE"], errors="coerce"
)

X["COLLECTION_TIME"] = pd.to_datetime(
    X["COLLECTION_TIME"],
    format="%H:%M:%S",
    errors="coerce"
).dt.hour

# Load trained model
model = joblib.load("hemolysis_model.pkl")

# Same reproducible test split
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)

# Permutation importance
result = permutation_importance(
    model,
    X_test,
    y_test,
    scoring="average_precision",
    n_repeats=5,
    random_state=42,
    n_jobs=-1
)

importance = pd.DataFrame({
    "Feature": features,
    "Importance": result.importances_mean
})

importance = importance.sort_values(
    by="Importance",
    ascending=False
)

print("\nRisk Factor Importance:")
print(importance.to_string(index=False))

importance.to_csv(
    "risk_factor_importance.csv",
    index=False
)

print("\nSaved risk_factor_importance.csv")
