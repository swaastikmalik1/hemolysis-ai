
import pandas as pd
import numpy as np
import joblib
import matplotlib.pyplot as plt

from sklearn.model_selection import GroupShuffleSplit
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.ensemble import RandomForestClassifier

from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    average_precision_score,
    roc_auc_score,
    precision_recall_curve
)

# --------------------------------
# 1. Load Dataset
# --------------------------------

df = pd.read_csv("dataset/prepared_data.csv")

df = df.dropna(
    subset=["HEMOLYSIS_FLAG", "PATIENT_ID"]
).copy()

y = df["HEMOLYSIS_FLAG"].astype(int)

# --------------------------------
# 2. Select Features
# --------------------------------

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

# Handle age values such as >89
X["PATIENT_AGE"] = X["PATIENT_AGE"].replace(">89", "89")

X["PATIENT_AGE"] = pd.to_numeric(
    X["PATIENT_AGE"],
    errors="coerce"
)

# Convert collection time to hour
X["COLLECTION_TIME"] = pd.to_datetime(
    X["COLLECTION_TIME"],
    format="%H:%M:%S",
    errors="coerce"
).dt.hour

# --------------------------------
# 3. Preprocessing
# --------------------------------

categorical_features = [
    "PATIENT_SEX",
    "PATIENT_RACE",
    "NURSING_UNIT",
    "ENCOUNTER_TYPE",
    "MEDICAL_SERVICE",
    "SPECIMEN_TYPE",
    "COLLECTION_DAY"
]

numeric_features = [
    "PATIENT_AGE",
    "COLLECTION_TIME"
]

numeric_pipeline = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler())
])

categorical_pipeline = Pipeline([
    ("imputer", SimpleImputer(strategy="most_frequent")),
    ("encoder", OneHotEncoder(handle_unknown="ignore"))
])

preprocessor = ColumnTransformer([
    ("num", numeric_pipeline, numeric_features),
    ("cat", categorical_pipeline, categorical_features)
])

# --------------------------------
# 4. Random Forest
# --------------------------------

model = RandomForestClassifier(
    n_estimators=300,
    class_weight="balanced",
    random_state=42,
    n_jobs=-1,
    min_samples_leaf=5
)

pipeline = Pipeline([
    ("preprocessor", preprocessor),
    ("model", model)
])

# --------------------------------
# 5. Patient-wise Train/Test Split
# --------------------------------

groups = df["PATIENT_ID"]

splitter = GroupShuffleSplit(
    n_splits=1,
    test_size=0.2,
    random_state=42
)

train_idx, test_idx = next(
    splitter.split(X, y, groups=groups)
)

X_train = X.iloc[train_idx]
X_test = X.iloc[test_idx]

y_train = y.iloc[train_idx]
y_test = y.iloc[test_idx]

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

print("Training positives:", int(y_train.sum()))
print("Testing positives:", int(y_test.sum()))

print(
    "Patient overlap:",
    len(
        set(groups.iloc[train_idx])
        & set(groups.iloc[test_idx])
    )
)

# --------------------------------
# 6. Train Model
# --------------------------------

print("\nTraining model...")

pipeline.fit(X_train, y_train)

# --------------------------------
# 7. Probability Predictions
# --------------------------------

probabilities = pipeline.predict_proba(X_test)[:, 1]

print("\nPR-AUC (Average Precision):")
print(average_precision_score(y_test, probabilities))

if y_test.nunique() == 2:
    print("\nROC-AUC:")
    print(roc_auc_score(y_test, probabilities))
else:
    print("\nROC-AUC cannot be calculated: only one class in test set.")

# --------------------------------
# 8. Precision-Recall Curve
# --------------------------------

precision, recall, thresholds = precision_recall_curve(
    y_test,
    probabilities
)

plt.figure(figsize=(8, 6))

plt.plot(
    recall,
    precision,
    label="Random Forest"
)

plt.xlabel("Recall")
plt.ylabel("Precision")
plt.title("Precision-Recall Curve")
plt.legend()
plt.grid(True)

plt.savefig("precision_recall_curve.png")
plt.show()

# --------------------------------
# 9. Threshold Tuning
# --------------------------------

# Select threshold maximizing F1 score
# This is an exploratory choice, not a clinical threshold.

f1_scores = (
    2 * precision[:-1] * recall[:-1]
    / (precision[:-1] + recall[:-1] + 1e-10)
)

best_index = np.argmax(f1_scores)
best_threshold = thresholds[best_index]

print("\nSelected threshold (maximum F1):")
print(best_threshold)

print("\nPrecision at selected threshold:")
print(precision[best_index])

print("\nRecall at selected threshold:")
print(recall[best_index])

# --------------------------------
# 10. Predictions Using Tuned Threshold
# --------------------------------

predictions_tuned = (
    probabilities >= best_threshold
).astype(int)

print("\nClassification Report - Tuned Threshold:")

print(
    classification_report(
        y_test,
        predictions_tuned,
        zero_division=0
    )
)

print("\nConfusion Matrix - Tuned Threshold:")

print(
    confusion_matrix(
        y_test,
        predictions_tuned
    )
)

# --------------------------------
# 11. Save Model
# --------------------------------

joblib.dump(
    pipeline,
    "hemolysis_model.pkl"
)

print("\nModel saved successfully as hemolysis_model.pkl")

print("\nSelected threshold saved as threshold.txt")

with open("threshold.txt", "w") as file:
    file.write(str(best_threshold))
