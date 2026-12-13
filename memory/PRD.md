# HemoGuard AI — PRD

## Original problem
Full-stack academic healthcare AI app "HemoGuard AI" (AI-Based Hemolysis Detection and Blood Sample Quality Assessment for Reducing Recollection), integrating the user's existing project: hemolysis_model.pkl + threshold.txt (Model A), pre_analytical_model.pkl (Model B), prepared_data.csv, pre_analytical_hemolysis_data.csv. Sections: Overview, Hemolysis Prediction, Sample Quality, Batch, Analytics, XAI, Dataset Explorer, History, Reports, Model Info, Settings, About. No fabricated metrics/claims.

## User choices
- Files uploaded (zip) → integrated
- Sign-in: Emergent-managed Google (Clerk, google only); per-user data isolation
- AI plain-language summaries for pre-analytical results (Claude Sonnet via Emergent LLM key), labelled AI-generated
- Storage: MongoDB (platform) instead of SQLite

## Architecture
FastAPI (core/, routes/, services/) + MongoDB; React (CRA, JS) + Tailwind + shadcn + Recharts; ReportLab PDFs; SHAP interventional TreeExplainer.
Original pkl (sklearn 1.10) can't load on Python 3.11/sklearn 1.9.1 → loader tries original first, falls back to rebuild from user's training scripts (artifacts/compatible). Global SHAP precomputed offline (scripts/compute_global_shap.py).

## Implemented (2026-12-12)
- Both prediction modules with validation, saved threshold, configurable categories, SHAP local explanations, rule-based guidance, AI summary SSE
- Batch CSV validate/run/progress/results/errors CSV/templates; history with review/notes/delete/export; PDF reports (single + batch)
- Overview KPIs/charts, analytics with filters + observed training-data rates, dataset explorer (paging, search, filters, profiles, heatmap, export, identifiers hidden), Model Info (hold-out metrics, PR/ROC, confusion matrix), Settings, About
- Fixes after testing: race "not recorded" now imputed correctly (NaN), atomic batch run claim, results.csv skips deleted predictions, model feature order independent of SHAP setup

## Backlog
- P1: keyboard access for History rows and CSV dropzone; form label associations; restrict CORS origins
- P1: batch delete/fail while running (cancel worker), retry failed batch
- P2: age >89 stored as entered (currently capped like training), out-of-order guard on XAI selector, dataset filter chip when demographics hidden
- P2: explicit error if threshold.txt missing

## Update (2026-12-12)
- Per user: removed Dataset Explorer, Prediction History, Model Information, Settings and About pages from the app, plus the top disclaimer banner, the 'Academic prototype' badge and the sign-in page disclaimer. Recent predictions on Overview open a details dialog (review/notes/PDF/delete). Backend endpoints kept.

## Update 2 (2026-12-12)
- Model B retrained with monotonic constraint on processing_delay_min (scripts/train_pre_monotonic.py → artifacts/compatible/pre_analytical_model_monotonic.joblib, loaded first). Delay ↑ ⇒ risk never ↓ with other inputs fixed.
- Removed page tags, Analytics page; Explainable AI simplified (selector, feature impact bar, up/down lists, overall importance).
- Settings always defaults now (page removed). XAI selector stale-record fix; old result cleared on new submit.

## Update 3 (2026-12-12) — Model A → ReCollect AI
- /predict now "ReCollect AI — Hemolysis Prevention Intelligence": observed-data dashboard on AACC hemolysis_index_results.csv (specimen-level dedup, max HI, redraw if any test HI > orderable threshold), collector table (Wilson CI labels), 6 pattern charts, cost estimates from redraw_costs.csv, Training Priorities, CSV upload with column mapping (Specimen ID + HI required; optional threshold/cost), analysed in memory, kept separate from AACC.
- Backend: services/recollect.py, routes/recollect.py (/api/recollect/*). Old Model A prediction API retained for Batch/XAI/Overview.
- Removed result-screen cautions (prior request).
- Backlog: keyboard-accessible upload, label associations, per-encounter costs for uploads, AM/PM time parsing, conflicting specimen metadata handling, uncapped cost-by-unit table, PDF report text cautions.

## Update 4 (2026-12-12) — Model A → ReCollect AI Hospital Hemolysis Quality Intelligence
- Replaced redraw/cost/collector version. /predict: CSV upload (object storage, per-user datasets, mapping, validation), HI settings (no default cutoff, test-specific cutoffs, min specimens, unit names/departments), overview KPIs, department/unit/service/encounter/test analysis with Wilson CI, findings, period tracking (analyser check), PDF report. Backend: services/quality.py, quality_report.py, storage.py, routes/quality.py.
- Backlog: analyser/cutoff snapshot per dataset for strict comparability, conflicting unit metadata per specimen, hard-delete storage files, accessible select labels, uncapped PDF tables + tracking in PDF, unit chart, drill-down from department to wards, sortable tables.

## Update 5 (2026-12-13)
- Sign-in removed entirely (Clerk frontend + require_user now returns user_id "local"; existing records migrated to "local").
- "HemoGuard AI" name removed → "Hemolysis Analysis". Model A/B labels → "Hemolysis Risk Model" / "Sample Quality Model".
- Overview: 4 KPIs, risk distribution, model comparison chart + table; recent predictions and risk trend removed.
