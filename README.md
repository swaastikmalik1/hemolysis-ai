# Hemolysis Analysis

**AI-Based Hemolysis Detection and Blood Sample Quality Assessment for Reducing Recollection** — an academic CSE major-project prototype. Not clinically validated; not for diagnostic use.

## What it does
- **Model A – Hemolysis Risk Prediction**: your `hemolysis_model.pkl` pipeline (features: PATIENT_AGE, PATIENT_SEX, PATIENT_RACE, NURSING_UNIT, ENCOUNTER_TYPE, MEDICAL_SERVICE, SPECIMEN_TYPE, COLLECTION_DAY, COLLECTION_TIME[hour]) with the saved `threshold.txt` (0.3118).
- **Model B – Pre-Analytical Sample Quality**: your `pre_analytical_model.pkl` pipeline (needle_gauge, collection_method, collection_site, tourniquet_time_min, difficult_venipuncture, collection_attempts, tube_fill, transport_method, processing_delay_min); threshold 0.50 as in your `app.py` (configurable).
- SHAP explanations, batch CSV scoring with validation, prediction history with review notes, PDF reports, and rule-based handling guidance.
- Hospital quality analysis for uploaded CSVs and a bundled demonstration dataset.

## Run locally

The launcher supports Linux and macOS (Apple silicon and Intel). Use Python 3.12 with `venv`, Node.js 20.9 or newer with Corepack or Yarn Classic, and a running Docker Engine with Docker Compose. On macOS, start [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) before running the script. The launcher works with the Bash supplied by macOS.

```bash
./run.sh
```

Open [Hemolysis Analysis](http://127.0.0.1:3000) once the script prints **App is ready**. The first run installs dependencies, starts MongoDB, and loads the bundled models. Open the [API docs](http://127.0.0.1:8001/docs) to explore the backend. Press Ctrl+C to stop the app and the MongoDB container it started.

Set `FRONTEND_PORT`, `BACKEND_PORT`, or `MONGO_PORT` in the shell to override the default ports. To use your own MongoDB, set `MONGO_URL` and optionally `DB_NAME` in the shell or in `backend/.env`. The default database name is `hemolysis`.

## Local data

The app uses a single local workspace. MongoDB stores records in a named Docker volume, and hospital quality uploads live in `.runtime/uploads/`. Both persist across restarts. Set `UPLOAD_STORAGE_DIR` to an absolute path in `backend/.env` to use another directory.

To restore historical hospital quality uploads, import their MongoDB records and place the exported CSVs under the upload directory at the relative paths recorded in `storage_path`.

## Model artifacts

The original `.pkl` files in `backend/artifacts/original/` were saved with scikit-learn 1.10.0. The local environment pins scikit-learn 1.9.1.
- The hemolysis loader tries the original artifact first and falls back to the bundled runtime-compatible rebuild when necessary.
- The pre-analytical loader prefers the bundled monotonic model. See the loaded variants at `/api/models/status`.
- Hold-out metrics for Model A come from that reproduced patient-grouped 20% split. Model B is trained on all synthetic rows, so its evaluation is reported as unavailable.

## Explainability note
`tree_path_dependent` SHAP was not additive for Model A in this runtime, so the app uses SHAP TreeExplainer in **interventional** mode (probability output, 100 background rows from the training data). Contributions sum exactly to the predicted probability.

## Project structure
```
backend/
  server.py              FastAPI app assembly
  core/                  config, local workspace, MongoDB connection + indexes
  routes/                system, predictions, batch, analytics, datasets, reports
  services/              model_registry (inference + SHAP), features (schemas/validation),
                         rules (guidance), datasets, reports (ReportLab), records, upload storage
  artifacts/original/    your untouched model files + threshold.txt
  artifacts/compatible/  runtime-compatible rebuilds, build metadata, global SHAP caches
  data/                  prepared_data.csv, pre_analytical_hemolysis_data.csv, your analysis CSVs
  scripts/               build_compatible_models.py, compute_global_shap.py
frontend/src/
  pages/ components/ charts/ layouts/ hooks/ lib/
```

## Limits & privacy

Batch scoring accepts CSVs up to 5 MB and 5,000 rows. Hospital quality uploads accept CSVs up to 20 MB. Model files load only from the fixed artifact folders.
