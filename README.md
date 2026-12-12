# HemoGuard AI

**AI-Based Hemolysis Detection and Blood Sample Quality Assessment for Reducing Recollection** — an academic CSE major-project prototype. Not clinically validated; not for diagnostic use.

## What it does
- **Model A – Hemolysis Risk Prediction**: your `hemolysis_model.pkl` pipeline (features: PATIENT_AGE, PATIENT_SEX, PATIENT_RACE, NURSING_UNIT, ENCOUNTER_TYPE, MEDICAL_SERVICE, SPECIMEN_TYPE, COLLECTION_DAY, COLLECTION_TIME[hour]) with the saved `threshold.txt` (0.3118).
- **Model B – Pre-Analytical Sample Quality**: your `pre_analytical_model.pkl` pipeline (needle_gauge, collection_method, collection_site, tourniquet_time_min, difficult_venipuncture, collection_attempts, tube_fill, transport_method, processing_delay_min); threshold 0.50 as in your `app.py` (configurable).
- SHAP explanations (local waterfall/impact, global importance and summary plot), batch CSV scoring with validation, analytics, dataset explorer, prediction history with review notes, PDF reports, rule-based handling guidance, optional AI plain-language summaries (labelled AI-generated).

## Model artifacts — important
Your original `.pkl` files were saved with **scikit-learn 1.10.0** (requires Python ≥ 3.12). This server runs Python 3.11 / scikit-learn 1.9.1, which cannot unpickle them (tree format mismatch).
- Originals are preserved untouched in `backend/artifacts/original/`. The loader **always tries them first**.
- If they fail, it uses `backend/artifacts/compatible/*.joblib`, rebuilt by `backend/scripts/build_compatible_models.py` from your own `train_model.py` / `pre_analytical_model.py` logic (same data, features, preprocessing, hyper-parameters, random seeds and patient-grouped split). The Model Information page shows which artifact is in use, its SHA-256 and the load error.
- Hold-out metrics for Model A come from that reproduced patient-grouped 20% split. Model B is trained on all synthetic rows, so its evaluation is reported as unavailable.

## Explainability note
`tree_path_dependent` SHAP was not additive for Model A in this runtime, so the app uses SHAP TreeExplainer in **interventional** mode (probability output, 100 background rows from the training data). Contributions sum exactly to the predicted probability.

## Project structure
```
backend/
  server.py              FastAPI app assembly
  clerk_auth.py          sign-in (Emergent-managed Clerk, Google)
  core/                  config, MongoDB connection + indexes
  routes/                system, predictions, batch, analytics, datasets, reports
  services/              model_registry (inference + SHAP), features (schemas/validation),
                         rules (guidance), datasets, reports (ReportLab), ai_summary, records
  artifacts/original/    your untouched model files + threshold.txt
  artifacts/compatible/  runtime-compatible rebuilds, build metadata, global SHAP caches
  data/                  prepared_data.csv, pre_analytical_hemolysis_data.csv, your analysis CSVs
  scripts/               build_compatible_models.py, compute_global_shap.py
frontend/src/
  pages/ components/ charts/ layouts/ hooks/ lib/
```

## Storage
Persistent storage uses MongoDB (the platform database) with collections `predictions`, `batch_jobs`, `review_notes`, `app_settings`, `model_metadata`, `dataset_metadata`. Records are isolated per signed-in user.

## Running locally
Backend (Python 3.11+):
```
cd backend
pip install -r requirements.txt
# .env: MONGO_URL, DB_NAME, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, EMERGENT_LLM_KEY (optional, AI summaries)
python scripts/build_compatible_models.py   # only if artifacts/compatible is missing
python scripts/compute_global_shap.py       # only if global SHAP caches are missing
uvicorn server:app --host 0.0.0.0 --port 8001
```
Frontend:
```
cd frontend
yarn install
# .env: REACT_APP_BACKEND_URL=http://localhost:8001
yarn start
```
With Python ≥ 3.12 and scikit-learn 1.10, the original `.pkl` artifacts load directly.

## Limits & privacy
CSV uploads: `.csv` only, 5 MB, 5,000 rows; filenames sanitised; files are parsed, never executed or stored. Pickles load only from the fixed artifact folders. Identifier columns (ORDER_ID, PATIENT_ID, SPECIMEN_ID, COLLECTOR_ID) are never displayed; demographic columns are hidden by default. No regulatory compliance (e.g. HIPAA) is claimed.
