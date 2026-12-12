
import joblib
import pandas as pd
import numpy as np

print("Loading model...")

model = joblib.load("hemolysis_model.pkl")

print("Loading dataset...")

data = pd.read_csv("dataset/prepared_data.csv")

# Features used by the model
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

# Check required columns
missing = [col for col in features if col not in data.columns]

if missing:
    raise ValueError("Missing columns in dataset: " + str(missing))

data = data[features].copy()

# --------------------------------
# AGE CONVERSION
# --------------------------------

data["PATIENT_AGE"] = (
    data["PATIENT_AGE"]
    .astype(str)
    .str.strip()
    .replace({">89": "90"})
)

data["PATIENT_AGE"] = pd.to_numeric(
    data["PATIENT_AGE"],
    errors="coerce"
)

# --------------------------------
# COLLECTION TIME CONVERSION
# --------------------------------

time_values = data["COLLECTION_TIME"].astype(str).str.strip()

# Convert times such as 11:34:00 to hour 11
parsed_time = pd.to_datetime(
    time_values,
    errors="coerce"
)

data["COLLECTION_TIME"] = parsed_time.dt.hour

# --------------------------------
# CLEAN DATA
# --------------------------------

data = data.dropna(subset=["PATIENT_AGE"])

data = data.dropna(subset=["COLLECTION_TIME"])

data["COLLECTION_TIME"] = data["COLLECTION_TIME"].astype(int)

if len(data) == 0:
    raise ValueError("No usable rows remain after cleaning.")

# Use representative sample
sample = data.sample(
    n=min(1000, len(data)),
    random_state=42
).copy()

print("Rows used for analysis:", len(sample))


# --------------------------------
# PREDICTION FUNCTION
# --------------------------------

def average_risk(df):

    probabilities = model.predict_proba(df)

    # Locate probability column for class 1
    classes = list(model.classes_)

    if 1 not in classes:
        raise ValueError(
            "Class 1 was not found in model.classes_: "
            + str(classes)
        )

    class_index = classes.index(1)

    risk = probabilities[:, class_index].mean() * 100

    return risk


# --------------------------------
# AGE ANALYSIS
# --------------------------------

print("Analyzing age...")

age_results = []

for age in [20, 30, 40, 50, 60, 70, 80, 90]:

    changed = sample.copy()

    changed["PATIENT_AGE"] = age

    risk = average_risk(changed)

    age_results.append({
        "Age": age,
        "Average_Predicted_Risk_%": round(risk, 3)
    })

age_df = pd.DataFrame(age_results)

age_df["Change_vs_previous"] = (
    age_df["Average_Predicted_Risk_%"].diff()
)

age_df.to_csv("age_risk_analysis.csv", index=False)


# --------------------------------
# COLLECTION TIME ANALYSIS
# --------------------------------

print("Analyzing collection time...")

time_results = []

for hour in range(24):

    changed = sample.copy()

    changed["COLLECTION_TIME"] = hour

    risk = average_risk(changed)

    time_results.append({
        "Collection_Hour": hour,
        "Average_Predicted_Risk_%": round(risk, 3)
    })

time_df = pd.DataFrame(time_results)

time_df["Change_vs_previous"] = (
    time_df["Average_Predicted_Risk_%"].diff()
)

time_df.to_csv("collection_time_risk.csv", index=False)


# --------------------------------
# CATEGORICAL FEATURE ANALYSIS
# --------------------------------

print("Analyzing categorical features...")

categorical_features = [
    "PATIENT_SEX",
    "PATIENT_RACE",
    "NURSING_UNIT",
    "ENCOUNTER_TYPE",
    "MEDICAL_SERVICE",
    "SPECIMEN_TYPE",
    "COLLECTION_DAY"
]

for feature in categorical_features:

    categories = data[feature].dropna().unique()

    category_results = []

    for category in categories:

        changed = sample.copy()

        changed[feature] = category

        risk = average_risk(changed)

        category_results.append({
            "Feature": feature,
            "Category": category,
            "Average_Predicted_Risk_%": round(risk, 3)
        })

    category_df = pd.DataFrame(category_results)

    category_df = category_df.sort_values(
        "Average_Predicted_Risk_%",
        ascending=False
    )

    filename = feature.lower() + "_risk_analysis.csv"

    category_df.to_csv(filename, index=False)

    print("Saved:", filename)


# --------------------------------
# COMPLETE
# --------------------------------

print("\nAnalysis completed successfully!")

print("Generated files:")
print("- age_risk_analysis.csv")
print("- collection_time_risk.csv")

print("Categorical feature analysis files were also saved.")
