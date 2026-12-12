"""Loads the project's trained pipelines and runs inference + SHAP explanations.

Load order per model: the original artifact (artifacts/original) first; if this runtime cannot unpickle it
(e.g. scikit-learn version mismatch), the runtime-compatible rebuild (artifacts/compatible), produced by
scripts/build_compatible_models.py from the project's own training code, data and random seeds.
Pickles are only ever loaded from these fixed local directories — never from user uploads."""
import hashlib
import json
import logging
import threading
import time
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
import sklearn

from core.config import COMPAT_DIR, HEMO, MODEL_LABELS, ORIGINAL_DIR, PRE
from services import datasets, features

log = logging.getLogger("hemoguard.models")

SPECS = {
    HEMO: {"original": "hemolysis_model.pkl", "compatible": "hemolysis_model.joblib", "script": "train_model.py",
           "algorithm": "RandomForestClassifier (300 trees, min_samples_leaf=5, class_weight=balanced)"},
    PRE: {"original": "pre_analytical_model.pkl", "compatible": "pre_analytical_model.joblib", "script": "pre_analytical_model.py",
          "adjusted": "pre_analytical_model_monotonic.joblib",
          "algorithm": "RandomForestClassifier (200 trees, class_weight=balanced, monotonic increasing in processing_delay_min)"},
}
GLOBAL_SAMPLE = 200
BACKGROUND = 100
SHAP_METHOD = ("SHAP TreeExplainer (interventional, probability output, 100 background rows from the training dataset); "
               "one-hot contributions summed per original feature")


def _sha(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:12]


def _sanitize(exc: Exception) -> str:
    msg = f"{type(exc).__name__}: {exc}"
    return msg.replace(str(ORIGINAL_DIR), "<artifacts>").replace(str(COMPAT_DIR), "<artifacts>")[:300]


def _original_version(path) -> str | None:
    try:
        with open(path, "rb") as fh:
            blob = fh.read(400000)
        i = blob.find(b"_sklearn_version")
        if i >= 0:
            seg = blob[i + 16:i + 40]
            import re
            m = re.search(rb"(\d+\.\d+(\.\d+)?)", seg)
            return m.group(1).decode() if m else None
    except OSError:
        pass
    return None


class LoadedModel:
    def __init__(self, model_type: str):
        self.model_type = model_type
        self.pipeline = None
        self.explainer = None
        self.variant = None
        self.status = "loading"
        self.original_error = None
        self.sha = None
        self.feature_order: list[str] = []
        self.encoded_names: list[str] = []
        self.groups: dict[str, list[int]] = {}
        self.base_value = None
        self.global_shap = None
        self.load_seconds = None


class ModelRegistry:
    def __init__(self):
        self.models = {m: LoadedModel(m) for m in (HEMO, PRE)}
        self.ready = threading.Event()
        self.build_meta = {}
        self.thresholds = {}

    # ---------- loading ----------
    def start(self):
        threading.Thread(target=self._load_all, daemon=True).start()

    def _load_all(self):
        meta_path = COMPAT_DIR / "build_metadata.json"
        self.build_meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        try:
            self.thresholds[HEMO] = float((ORIGINAL_DIR / "threshold.txt").read_text().strip())
        except (OSError, ValueError) as exc:
            log.error("threshold.txt unavailable: %s", exc)
        for m in (HEMO, PRE):
            self._load(m)
        self.ready.set()
        for m in (HEMO, PRE):
            self._compute_global(m, cache_only=True)

    def _load(self, m: str):
        lm, spec = self.models[m], SPECS[m]
        t0 = time.time()
        orig, compat = ORIGINAL_DIR / spec["original"], COMPAT_DIR / spec["compatible"]
        adjusted = COMPAT_DIR / spec["adjusted"] if spec.get("adjusted") else None
        try:
            if adjusted and adjusted.exists():
                lm.pipeline, lm.variant, lm.sha = joblib.load(adjusted), "delay_monotonic", _sha(adjusted)
            else:
                lm.pipeline, lm.variant, lm.sha = joblib.load(orig), "original", _sha(orig)
        except Exception as exc:
            lm.original_error = _sanitize(exc)
            log.warning("Original %s artifact could not be loaded: %s", m, lm.original_error)
            try:
                lm.pipeline, lm.variant, lm.sha = joblib.load(compat), "compatible_rebuild", _sha(compat)
            except Exception as exc2:
                lm.status = "unavailable"
                lm.original_error = f"{lm.original_error} | compatible rebuild: {_sanitize(exc2)}"
                log.error("No usable %s model: %s", m, lm.original_error)
                return
        lm.feature_order = list(lm.pipeline.feature_names_in_)
        try:
            import shap
            pre, forest = lm.pipeline.named_steps["preprocessor"], lm.pipeline.named_steps["model"]
            lm.encoded_names = list(pre.get_feature_names_out())
            for f in lm.feature_order:
                lm.groups[f] = [i for i, n in enumerate(lm.encoded_names)
                                if n.split("__", 1)[1] == f or n.split("__", 1)[1].startswith(f + "_")]
            lm.explainer = shap.TreeExplainer(forest, data=self._transform(lm, self._sample_frame(m, BACKGROUND, 11)),
                                              feature_perturbation="interventional", model_output="probability")
            ev = np.asarray(lm.explainer.expected_value).ravel()
            lm.base_value = float(ev[1] if ev.size > 1 else ev[0])
        except Exception as exc:
            log.error("SHAP explainer unavailable for %s: %s", m, exc)
        lm.status = "ready"
        lm.load_seconds = round(time.time() - t0, 2)
        log.info("Loaded %s model (%s) in %ss", m, lm.variant, lm.load_seconds)

    # ---------- inference ----------
    def get(self, m: str) -> LoadedModel:
        lm = self.models[m]
        if lm.status != "ready":
            raise RuntimeError("Model is still loading" if lm.status == "loading" else "Model artifact unavailable")
        return lm

    def threshold(self, m: str, settings: dict) -> tuple[float, str]:
        if m == HEMO and HEMO in self.thresholds:
            return self.thresholds[HEMO], "threshold.txt (max-F1 threshold saved by train_model.py)"
        return float(settings["pre_threshold"]), "Settings (default 0.50, as used in the project's app.py)"

    def predict(self, m: str, rows: list[dict]) -> np.ndarray:
        lm = self.get(m)
        X = features.to_frame(m, rows, lm.feature_order)
        return lm.pipeline.predict_proba(X)[:, 1]

    def _sample_frame(self, m: str, n: int, seed: int) -> pd.DataFrame:
        df = datasets.load(m)
        rows = []
        for rec in df.sample(n=min(n * 2, len(df)), random_state=seed).to_dict(orient="records"):
            if m == HEMO:
                rec = {**rec, "COLLECTION_TIME": str(rec["COLLECTION_TIME"])}
            clean, errs = features.validate_row(m, rec)
            if not errs:
                rows.append(clean)
        return features.to_frame(m, rows[:n], self.models[m].feature_order)

    @staticmethod
    def _transform(lm: LoadedModel, X: pd.DataFrame) -> np.ndarray:
        Xt = lm.pipeline.named_steps["preprocessor"].transform(X)
        return Xt.toarray() if hasattr(Xt, "toarray") else np.asarray(Xt)

    def _shap_matrix(self, lm: LoadedModel, X: pd.DataFrame) -> np.ndarray:
        sv = lm.explainer.shap_values(self._transform(lm, X), check_additivity=False)
        if isinstance(sv, list):
            return np.asarray(sv[1])
        sv = np.asarray(sv)
        return sv[:, :, 1] if sv.ndim == 3 else sv

    def explain(self, m: str, row: dict) -> dict | None:
        lm = self.get(m)
        if lm.explainer is None:
            return None
        X = features.to_frame(m, [row], lm.feature_order)
        sv = self._shap_matrix(lm, X)[0]
        contribs = []
        for f in lm.feature_order:
            contribs.append({"feature": f, "label": features.LABELS.get(f, f), "value": row.get(f),
                             "contribution": float(sv[lm.groups[f]].sum()), "sensitive": f in features.SENSITIVE})
        contribs.sort(key=lambda c: abs(c["contribution"]), reverse=True)
        encoded = sorted(({"name": lm.encoded_names[i].split("__", 1)[1], "contribution": float(sv[i])}
                          for i in range(len(sv)) if abs(sv[i]) > 1e-9), key=lambda e: abs(e["contribution"]), reverse=True)[:15]
        return {"method": SHAP_METHOD,
                "base_value": lm.base_value, "contributions": contribs, "encoded_top": encoded,
                "output_space": "predicted probability of the positive class"}

    def _compute_global(self, m: str, cache_only: bool = False):
        # Heavy: run offline via scripts/compute_global_shap.py; the server only reads the cache.
        lm = self.models[m]
        if lm.status != "ready" or lm.explainer is None:
            return
        cache = COMPAT_DIR / f"global_shap_{m}_{lm.sha}.json"
        if cache.exists():
            lm.global_shap = json.loads(cache.read_text())
            return
        if cache_only:
            log.warning("Global SHAP cache missing for %s; run scripts/compute_global_shap.py", m)
            return
        try:
            t0 = time.time()
            X = self._sample_frame(m, GLOBAL_SAMPLE, 7)
            rows = X.to_dict(orient="records")
            sv = self._shap_matrix(lm, X)
            grouped = np.column_stack([sv[:, lm.groups[f]].sum(axis=1) for f in lm.feature_order])
            importance = sorted(({"feature": f, "label": features.LABELS.get(f, f), "mean_abs_shap": float(np.abs(grouped[:, j]).mean()),
                                  "mean_shap": float(grouped[:, j].mean()), "sensitive": f in features.SENSITIVE}
                                 for j, f in enumerate(lm.feature_order)), key=lambda d: d["mean_abs_shap"], reverse=True)
            summary = []
            for j, f in enumerate(lm.feature_order):
                col = X[f]
                numeric = pd.api.types.is_numeric_dtype(col) and col.nunique() > 4
                if numeric:
                    lo, hi = float(col.min()), float(col.max())
                    norm = ((col - lo) / (hi - lo if hi > lo else 1)).tolist()
                points = [{"shap": float(grouped[i, j]), "value": None if pd.isna(col.iloc[i]) else str(col.iloc[i]),
                           "norm": float(norm[i]) if numeric else None} for i in range(len(col))]
                summary.append({"feature": f, "label": features.LABELS.get(f, f), "numeric": bool(numeric), "points": points})
            lm.global_shap = {"sample_size": len(rows), "base_value": lm.base_value, "importance": importance, "summary": summary,
                              "computed_at": datetime.now(timezone.utc).isoformat(), "seconds": round(time.time() - t0, 1),
                              "sample_source": datasets.DATASETS[m]["name"] + " (random sample, seed 7)"}
            cache.write_text(json.dumps(lm.global_shap))
        except Exception as exc:
            log.error("Global SHAP failed for %s: %s", m, exc)

    # ---------- metadata ----------
    def info(self, m: str, settings: dict) -> dict:
        lm, spec = self.models[m], SPECS[m]
        thr, thr_src = self.threshold(m, settings) if (m == PRE or HEMO in self.thresholds) else (None, "unavailable")
        ev = self.build_meta.get(m, {}) if m == HEMO else {}
        return {
            "model_type": m, "name": MODEL_LABELS[m], "status": lm.status, "variant": lm.variant,
            "variant_label": {"original": "Original project artifact", "compatible_rebuild": "Runtime-compatible rebuild of your training script",
                              "delay_monotonic": "Retrained: risk rises with processing delay"}.get(lm.variant, "Unavailable"),
            "original_artifact": spec["original"], "original_sklearn_version": _original_version(ORIGINAL_DIR / spec["original"]),
            "original_load_error": lm.original_error, "runtime_sklearn_version": sklearn.__version__,
            "artifact_sha256": lm.sha, "training_script": spec["script"], "algorithm": spec["algorithm"],
            "features": lm.feature_order, "threshold": thr, "threshold_source": thr_src,
            "explainer": "SHAP TreeExplainer" if lm.explainer is not None else None,
            "version": f"{m}-{lm.variant}-{lm.sha}" if lm.sha else None,
            "training_data": datasets.DATASETS[m]["origin"],
            "synthetic_training_data": datasets.DATASETS[m]["synthetic"],
            "evaluation": ev or None,
            "evaluation_note": ("Metrics computed on the patient-grouped 20% hold-out split reproduced from train_model.py "
                                "(no patient overlap with the training split)." if m == HEMO else
                                self.build_meta.get(PRE, {}).get("note", "pre_analytical_model.py trains on all rows; independent evaluation is unavailable.")),
            "global_shap_ready": lm.global_shap is not None,
        }

    def version(self, m: str) -> dict:
        lm = self.models[m]
        return {"variant": lm.variant, "sha256": lm.sha, "sklearn": sklearn.__version__, "label": f"{m}-{lm.variant}-{lm.sha}"}


registry = ModelRegistry()
