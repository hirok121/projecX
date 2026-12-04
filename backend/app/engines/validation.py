"""
Upload-time smoke test for model directories.

After an admin uploads model files, we load them and run one prediction:
- tabular: on the imputer's training means (or config.json "smoke_test.input")
- image:   on a plain mid-grey image of the configured size

The model passes only if the prediction succeeds, gives one probability per class,
the probabilities sum to 1, and (when config.json gives one) the expected class matches.
Library-version warnings raised while unpickling (e.g. scikit-learn 1.7.1 vs 1.7.2)
are recorded, as are the server's library versions.
"""

import json
import math
import os
import platform
import warnings
from datetime import datetime, timezone
from importlib import metadata
from typing import Any, Dict, Optional

import numpy as np

from app.engines import gentabengine, genimgengine

MODEL_META_FILE = "model_meta.json"

_COMMON_LIBS = ["numpy", "pandas", "scikit-learn", "joblib"]
_TABULAR_LIBS = ["xgboost"]
_IMAGE_LIBS = ["tensorflow", "onnxruntime", "torch", "opencv-python-headless", "opencv-python"]


def _installed_versions(libs) -> Dict[str, str]:
    versions = {"python": platform.python_version()}
    for lib in libs:
        try:
            versions[lib] = metadata.version(lib)
        except metadata.PackageNotFoundError:
            pass
    return versions


def _imputer_of(estimator: Any) -> Optional[Any]:
    if hasattr(estimator, "imputer"):  # legacy chain
        return estimator.imputer
    for _, step in getattr(estimator, "steps", []):
        if hasattr(step, "statistics_"):
            return step
    return None


def _run_tabular(model_dir: str):
    predictor = gentabengine.load_model(model_dir, "smoke test")
    spec = predictor.config.get("smoke_test", {})
    sample = spec.get("input")
    if sample is None:
        imputer = _imputer_of(predictor.estimator)
        values = getattr(imputer, "statistics_", np.zeros(len(predictor.features)))
        sample = {f: float(v) for f, v in zip(predictor.features, values)}
    return predictor.predict(sample), len(predictor.classes), spec.get("expected_class")


def _run_image(model_dir: str):
    predictor = genimgengine.load_model(model_dir, "smoke test")
    inp = predictor.config["input"]
    grey = np.full((int(inp["height"]), int(inp["width"]), 3), 128, np.float32)
    n_classes = len(predictor.config["output"]["class_names"])
    return predictor.predict_array(grey, 255.0), n_classes, None


def _problem(prediction: Dict[str, Any], n_classes: int, expected: Optional[str]) -> str:
    if prediction.get("error"):
        return prediction["error"]
    probs = list(prediction["class_probability"].values())
    if len(probs) != n_classes:
        return f"Model returned {len(probs)} probabilities for {n_classes} classes"
    if not all(math.isfinite(p) for p in probs) or abs(sum(probs) - 1.0) > 1e-3:
        return (
            f"Probabilities sum to {sum(probs):.4f}, not 1. "
            "If the model outputs logits, set output.activation in config.json."
        )
    if expected is not None and prediction["prediction_class"] != expected:
        return (
            f"Smoke test expected '{expected}' but the model predicted "
            f"'{prediction['prediction_class']}'"
        )
    return ""


def smoke_test(model_dir: str, modality: str) -> Dict[str, Any]:
    """Load the model in model_dir and run one test prediction. Never raises."""
    is_tabular = str(getattr(modality, "value", modality)).lower() == "tabular"
    libs = _COMMON_LIBS + (_TABULAR_LIBS if is_tabular else _IMAGE_LIBS)
    result: Dict[str, Any] = {
        "ok": False,
        "error": "",
        "prediction": None,
        "class_probability": {},
        "warnings": [],
        "versions": _installed_versions(libs),
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        try:
            run = _run_tabular if is_tabular else _run_image
            prediction, n_classes, expected = run(model_dir)
            result["prediction"] = prediction.get("prediction_class")
            result["class_probability"] = prediction.get("class_probability", {})
            result["error"] = _problem(prediction, n_classes, expected)
        except Exception as e:
            result["error"] = f"{type(e).__name__}: {e}"

    version_warnings = []
    for w in caught:
        message = str(w.message).split("\n")[0]
        if "version" in message.lower() and message not in version_warnings:
            version_warnings.append(message)
    result["warnings"] = version_warnings
    result["ok"] = result["error"] == ""
    return result


def read_model_meta(model_dir: str) -> Dict[str, Any]:
    """The saved smoke-test result, or {} if the model was never tested."""
    try:
        with open(os.path.join(model_dir, MODEL_META_FILE)) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def write_model_meta(model_dir: str, result: Dict[str, Any]) -> str:
    """Save the smoke-test result (incl. library versions) next to the model files."""
    path = os.path.join(model_dir, MODEL_META_FILE)
    with open(path, "w") as f:
        json.dump(result, f, indent=2, default=str)
    return path
