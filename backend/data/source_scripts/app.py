import streamlit as st
import pandas as pd
import numpy as np
import joblib
import shap
import matplotlib.pyplot as plt
from datetime import time

# -----------------------------
# PAGE CONFIGURATION
# -----------------------------
st.set_page_config(
    page_title="Hemolysis Risk Assessment",
    page_icon="🩸",
    layout="wide"
)

st.title("🩸 Hemolysis Risk Assessment")
st.write(
    "AI-Based Hemolysis Detection and Blood Sample Quality "
    "Assessment for Reducing Recollection"
)

# -----------------------------
# LOAD AACC MODEL
# -----------------------------
@st.cache_resource
def load_model():
    model = joblib.load("hemolysis_model.pkl")

    with open("threshold.txt", "r") as file:
        threshold = float(file.read().strip())

    return model, threshold

model, threshold = load_model()

# -----------------------------
# LOAD DATASET
# -----------------------------
@st.cache_data
def load_dataset():
    return pd.read_csv("dataset/prepared_data.csv")

df = load_dataset()

# -----------------------------
# GET DROPDOWN OPTIONS
# -----------------------------
def get_options(column):
    values = df[column].dropna().unique().tolist()
    values = sorted(values, key=lambda x: str(x))
    return values

# -----------------------------
# AACC INPUT FORM
# -----------------------------
st.header("AACC-Based Hemolysis Assessment")

with st.form("hemolysis_form"):

    col1, col2, col3 = st.columns(3)

    with col1:
        patient_age = st.number_input(
            "Patient Age",
            min_value=0,
            max_value=120,
            value=40
        )

        patient_sex = st.selectbox(
            "Patient Sex",
            get_options("PATIENT_SEX")
        )

        patient_race = st.selectbox(
            "Patient Race",
            get_options("PATIENT_RACE")
        )

    with col2:
        nursing_unit = st.selectbox(
            "Nursing Unit",
            get_options("NURSING_UNIT")
        )

        encounter_type = st.selectbox(
            "Encounter Type",
            get_options("ENCOUNTER_TYPE")
        )

        medical_service = st.selectbox(
            "Medical Service",
            get_options("MEDICAL_SERVICE")
        )

    with col3:
        specimen_type = st.selectbox(
            "Specimen Type",
            get_options("SPECIMEN_TYPE")
        )

        collection_day = st.selectbox(
            "Collection Day",
            get_options("COLLECTION_DAY")
        )

        collection_time = st.time_input(
            "Collection Time",
            value=time(10, 0)
        )

    submitted = st.form_submit_button(
        "Predict Hemolysis Risk",
        use_container_width=True
    )

# -----------------------------
# AACC PREDICTION
# -----------------------------
if submitted:

    input_data = pd.DataFrame({
        "PATIENT_AGE": [patient_age],
        "PATIENT_SEX": [patient_sex],
        "PATIENT_RACE": [patient_race],
        "NURSING_UNIT": [nursing_unit],
        "ENCOUNTER_TYPE": [encounter_type],
        "MEDICAL_SERVICE": [medical_service],
        "SPECIMEN_TYPE": [specimen_type],
        "COLLECTION_DAY": [collection_day],
        "COLLECTION_TIME": [collection_time.hour]
    })

    probability = model.predict_proba(input_data)[0][1]
    prediction = int(probability >= threshold)

    st.divider()
    st.header("AACC Model Prediction")

    result_col1, result_col2 = st.columns(2)

    with result_col1:
        st.metric(
            "Predicted Hemolysis Risk Score",
            f"{probability * 100:.2f}%"
        )

    with result_col2:
        if prediction == 1:
            st.error("Model Flag: Higher Hemolysis Risk")
        else:
            st.success("Model Flag: Lower Hemolysis Risk")

    st.progress(float(probability))

    st.caption(
        f"Experimental classification threshold: {threshold:.4f}"
    )

    # -----------------------------
    # SHAP EXPLANATION
    # -----------------------------
    st.divider()
    st.header("Model Explainability")

    try:
        preprocessor = model.named_steps["preprocessor"]
        forest = model.named_steps["model"]

        transformed_input = preprocessor.transform(input_data)

        if hasattr(transformed_input, "toarray"):
            transformed_input = transformed_input.toarray()

        feature_names = preprocessor.get_feature_names_out()

        explainer = shap.TreeExplainer(
            forest,
            feature_perturbation="tree_path_dependent"
        )

        shap_values = explainer.shap_values(
            transformed_input,
            check_additivity=False
        )

        if isinstance(shap_values, list):
            contributions = np.asarray(shap_values[1])[0]

        else:
            shap_values = np.asarray(shap_values)

            if shap_values.ndim == 3:
                contributions = shap_values[0, :, 1]

            elif shap_values.ndim == 2:
                contributions = shap_values[0]

            else:
                raise ValueError(
                    "Unexpected SHAP output format."
                )

        if len(feature_names) != len(contributions):
            raise ValueError(
                "SHAP feature names and values do not match."
            )

        explanation_df = pd.DataFrame({
            "Feature": feature_names,
            "Contribution": contributions
        })

        explanation_df = explanation_df[
            ~explanation_df["Feature"].str.contains(
                "PATIENT_RACE",
                case=False,
                na=False
            )
        ].copy()

        explanation_df["Direction"] = np.where(
            explanation_df["Contribution"] > 0,
            "Pushes prediction higher",
            "Pushes prediction lower"
        )

        explanation_df["Magnitude"] = (
            explanation_df["Contribution"].abs()
        )

        explanation_df = explanation_df.sort_values(
            by="Magnitude",
            ascending=False
        )

        st.subheader(
            "Top Factors Influencing the Prediction"
        )

        top_features = explanation_df.head(10).copy()

        top_features["Contribution"] = (
            top_features["Contribution"].map(
                lambda x: f"{x:+.5f}"
            )
        )

        st.dataframe(
            top_features[
                ["Feature", "Contribution", "Direction"]
            ],
            use_container_width=True,
            hide_index=True
        )

        st.subheader(
            "Feature Contribution Visualization"
        )

        chart_df = explanation_df.head(10).copy()

        chart_df = chart_df.sort_values(
            by="Contribution"
        )

        fig, ax = plt.subplots(figsize=(10, 6))

        ax.barh(
            chart_df["Feature"],
            chart_df["Contribution"]
        )

        ax.axvline(
            x=0,
            linestyle="--",
            linewidth=1
        )

        ax.set_xlabel("SHAP Contribution")
        ax.set_ylabel("Feature")
        ax.set_title(
            "Top Feature Contributions to Model Output"
        )

        plt.tight_layout()
        st.pyplot(fig)
        plt.close(fig)

    except Exception as e:
        st.error(
            f"Could not generate SHAP explanation: {e}"
        )


# =========================================================
# PRE-ANALYTICAL HEMOLYSIS RISK ASSESSMENT
# =========================================================

st.divider()
st.header("Pre-Analytical Hemolysis Risk Assessment")

st.write(
    "Assess hemolysis risk based on blood collection "
    "and sample handling factors."
)

# -----------------------------
# LOAD PRE-ANALYTICAL MODEL
# -----------------------------
@st.cache_resource
def load_pre_analytical_model():
    return joblib.load("pre_analytical_model.pkl")


try:

    pre_model = load_pre_analytical_model()

    # -----------------------------
    # PRE-ANALYTICAL INPUT FORM
    # -----------------------------
    with st.form("pre_analytical_form"):

        pcol1, pcol2, pcol3 = st.columns(3)

        with pcol1:

            needle_gauge = st.selectbox(
                "Needle Gauge",
                [21, 22, 23, 25],
                index=1
            )

            collection_method = st.selectbox(
                "Collection Method",
                [
                    "Straight needle",
                    "Butterfly",
                    "IV catheter"
                ]
            )

            collection_site = st.selectbox(
                "Collection Site",
                [
                    "Antecubital",
                    "Hand-wrist",
                    "Other"
                ]
            )

        with pcol2:

            tourniquet_time_min = st.number_input(
                "Tourniquet Time (minutes)",
                min_value=0,
                max_value=180,
                value=1
            )

            difficult_venipuncture = st.selectbox(
                "Difficult Venipuncture",
                [0, 1],
                format_func=lambda x: "No" if x == 0 else "Yes"
            )

            collection_attempts = st.selectbox(
                "Collection Attempts",
                [1, 2, 3]
            )

        with pcol3:

            tube_fill = st.selectbox(
                "Tube Fill",
                ["Adequate", "Underfilled"]
            )

            transport_method = st.selectbox(
                "Transport Method",
                [
                    "Pneumatic tube",
                    "Manual"
                ]
            )

            processing_delay_min = st.number_input(
                "Processing Delay (minutes)",
                min_value=0,
                max_value=120,
                value=15
            )

        pre_submitted = st.form_submit_button(
            "Assess Sample Risk",
            use_container_width=True
        )

    # -----------------------------
    # PRE-ANALYTICAL PREDICTION
    # -----------------------------
    if pre_submitted:

        pre_input = pd.DataFrame({
            "needle_gauge": [needle_gauge],
            "collection_method": [collection_method],
            "collection_site": [collection_site],
            "tourniquet_time_min": [tourniquet_time_min],
            "difficult_venipuncture": [
                difficult_venipuncture
            ],
            "collection_attempts": [
                collection_attempts
            ],
            "tube_fill": [tube_fill],
            "transport_method": [transport_method],
            "processing_delay_min": [
                processing_delay_min
            ]
        })

        pre_score = pre_model.predict_proba(
            pre_input
        )[0][1]

        st.subheader("Pre-Analytical Assessment Result")

        st.metric(
            "Model Estimated Risk Score",
            f"{pre_score * 100:.2f}%"
        )

        st.progress(float(pre_score))

        if pre_score >= 0.5:
            st.warning(
                "Model Flag: Higher Pre-Analytical Risk"
            )
        else:
            st.success(
                "Model Flag: Lower Pre-Analytical Risk"
            )

        st.caption(
            "Experimental score generated using simulated training data. "
            "Not clinically validated."
        )

except FileNotFoundError:

    st.warning(
        "Pre-analytical model file not found. "
        "Run python3 pre_analytical_model.py "
        "to generate pre_analytical_model.pkl."
    )

except Exception as e:

    st.error(
        f"Could not load/run pre-analytical model: {e}"
    )


# -----------------------------
# ABOUT PROJECT
# -----------------------------
with st.expander("About This Project"):

    st.write("""
    **Objective:**

    To develop an AI-based system for predicting hemolysis risk
    and assessing blood sample quality, with the aim of reducing
    unnecessary sample recollection.

    *
    """)