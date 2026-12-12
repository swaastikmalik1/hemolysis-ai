from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
ORIGINAL_DIR = ARTIFACTS_DIR / "original"
COMPAT_DIR = ARTIFACTS_DIR / "compatible"
DATA_DIR = BASE_DIR / "data"

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_BATCH_ROWS = 5000
BATCH_CHUNK = 250

HEMO = "hemolysis"
PRE = "pre_analytical"
MODEL_TYPES = (HEMO, PRE)

MODEL_LABELS = {
    HEMO: "Hemolysis Risk Prediction (Model A)",
    PRE: "Pre-Analytical Sample Quality (Model B)",
}

DEFAULT_SETTINGS = {
    "hemolysis_moderate_cutoff": 0.20,
    "pre_threshold": 0.50,
    "pre_moderate_cutoff": 0.30,
    "ai_summary_enabled": True,
    "ai_summary_auto": False,
    "project_title": "AI-Based Hemolysis Detection and Blood Sample Quality Assessment for Reducing Recollection",
    "project_overview": (
        "The system uses machine learning to assess hemolysis risk and identify potentially concerning "
        "pre-analytical collection and handling parameters. Its objective is to explore how AI-assisted "
        "assessment may support laboratory quality management and help reduce avoidable specimen recollection."
    ),
    "team_members": "",
    "supervisor": "",
    "institution": "",
    "academic_year": "",
}

DISCLAIMER = (
    "HemoGuard AI is an academic research prototype. Model outputs are statistical estimates, not confirmed "
    "diagnoses. The system is not clinically validated, not FDA-approved and must not be used for real-world "
    "diagnostic or specimen-rejection decisions. Hemolysis can only be confirmed with a laboratory hemolysis "
    "index or another validated measurement."
)
