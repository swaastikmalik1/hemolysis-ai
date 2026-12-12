"""Precomputes global SHAP importance/summary caches (run once after building artifacts)."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.config import HEMO, PRE  # noqa: E402
from services.model_registry import registry  # noqa: E402

if __name__ == "__main__":
    registry._load_all()
    for m in (HEMO, PRE):
        t0 = time.time()
        row = registry.models[m]
        registry._compute_global(m)
        print(m, "global SHAP", "ok" if row.global_shap else "failed", f"{time.time() - t0:.1f}s")
