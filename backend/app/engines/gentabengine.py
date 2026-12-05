"""
gentabengine -> General Tabular Engine

Runs a scikit-learn-compatible tabular classifier from a directory holding:

- pipeline.pkl: a fitted sklearn Pipeline (e.g. imputer -> scaler -> model), saved with joblib.
  It is fed a DataFrame with the columns listed in "features".
- config.json: {"features": [...],
                "class_names": {"<label>": "<display name>"}  or  [names in model.classes_ order],
                "smoke_test": {"input": {...}, "expected_class": "..."}}   (optional)
  class_names may be omitted when the labels are already readable strings.
"""

import json
import os
from typing import Any, Dict, List, Optional, Union

import joblib
import numpy as np
import pandas as pd

PIPELINE_FILE = "pipeline.pkl"
CONFIG_FILE = "config.json"

ClassNames = Union[Dict[Any, str], List[str], None]


class GeneralPredictor:
    """Predicts with a fitted estimator that has predict, predict_proba and classes_."""

    def __init__(
        self,
        features: List[str],
        estimator: Any,
        class_names: ClassNames = None,
        model_name: str = "Model",
        config: Optional[Dict[str, Any]] = None,
    ):
        self.model_name = model_name
        self.features = list(features)
        self.estimator = estimator
        self.class_names = class_names
        self.config = config or {}
        self.classes = list(estimator.classes_)
        self.display_names = [self._display_name(i, c) for i, c in enumerate(self.classes)]

    def _display_name(self, index: int, label: Any) -> str:
        names = self.class_names
        if isinstance(names, (list, tuple)):
            return str(names[index])
        if isinstance(names, dict):
            for key in (label, str(label)):
                if key in names:
                    return str(names[key])
            try:
                if int(label) in names:
                    return str(names[int(label)])
            except (TypeError, ValueError):
                pass
        return str(label)

    def _prepare_input(self, input_data: Optional[Dict[str, Any]]) -> pd.DataFrame:
        cleaned = {}
        for key, value in (input_data or {}).items():
            if value is None or value == "":
                continue
            try:
                cleaned[key] = float(value)
            except (TypeError, ValueError):
                pass  # ignored, treated as missing

        missing = [f for f in self.features if f not in cleaned]
        if len(missing) > len(self.features) / 2:
            raise ValueError(
                f"Insufficient data: {len(missing)} features missing out of {len(self.features)}"
            )

        row = {f: cleaned.get(f, float("nan")) for f in self.features}
        return pd.DataFrame([row], columns=self.features)

    def predict(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """Predict one patient. Never raises; errors go in result['error']."""
        try:
            df = self._prepare_input(input_data)
            label = self.estimator.predict(df)[0]
            proba = self.estimator.predict_proba(df)[0]
            predicted = self.display_names[self.classes.index(label)]
            return {
                "model_name": self.model_name,
                "prediction_class": predicted,
                "class_probability": {
                    name: float(p) for name, p in zip(self.display_names, proba)
                },
                "confidence": float(np.max(proba)),
                "error": "",
            }
        except Exception as e:
            return {
                "model_name": self.model_name,
                "prediction_class": "Unknown",
                "class_probability": {},
                "confidence": 0.0,
                "error": str(e),
            }


def load_model(model_dir: str, model_name: str = "Model") -> GeneralPredictor:
    """Load a model directory: pipeline.pkl and config.json."""
    pipeline_path = os.path.join(model_dir, PIPELINE_FILE)
    if not os.path.exists(pipeline_path):
        raise FileNotFoundError(
            f"No {PIPELINE_FILE} found. Upload this model again as a fitted sklearn pipeline with {CONFIG_FILE}."
        )
    with open(os.path.join(model_dir, CONFIG_FILE)) as f:
        config = json.load(f)
    if "features" not in config:
        raise ValueError(f"{CONFIG_FILE} must list 'features'")
    pipeline = joblib.load(pipeline_path)
    return GeneralPredictor(config["features"], pipeline, config.get("class_names"), model_name, config)
