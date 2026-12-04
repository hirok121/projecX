"""
gentabengine -> General Tabular Engine

Runs any scikit-learn-compatible tabular classifier from a directory in one of two formats.

1. Pipeline format (preferred, one model file):
   - pipeline.pkl: a fitted sklearn Pipeline (e.g. imputer -> scaler -> model), saved with joblib.
     It is fed a DataFrame with the columns listed in "features".
   - config.json: {"features": [...],
                   "class_names": {"<label>": "<display name>"}  or  [names in model.classes_ order],
                   "smoke_test": {"input": {...}, "expected_class": "..."}}   (optional)
   class_names may be omitted when the labels are already readable strings.

2. Legacy format (5 files): features.pkl, imputer.pkl, scaler.pkl, model.pkl, class.pkl.
   Applied as imputer -> scaler -> model. convert_legacy_to_pipeline() turns it into format 1.
"""

import copy
import json
import os
from typing import Any, Dict, List, Optional, Union

import joblib
import numpy as np
import pandas as pd

PIPELINE_FILE = "pipeline.pkl"
CONFIG_FILE = "config.json"
LEGACY_FILES = ["features.pkl", "imputer.pkl", "scaler.pkl", "model.pkl", "class.pkl"]

ClassNames = Union[Dict[Any, str], List[str], None]


class _LegacyChain:
    """imputer -> scaler -> model, exactly as the original engine applied them."""

    def __init__(self, features, imputer, scaler, model):
        self.features = features
        self.imputer = imputer
        self.scaler = scaler
        self.model = model
        self.classes_ = model.classes_

    def _transform(self, df: pd.DataFrame) -> pd.DataFrame:
        imputed = pd.DataFrame(self.imputer.transform(df), columns=self.features)
        return pd.DataFrame(self.scaler.transform(imputed), columns=self.features)

    def predict(self, df):
        return self.model.predict(self._transform(df))

    def predict_proba(self, df):
        return self.model.predict_proba(self._transform(df))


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


def _as_list(features) -> List[str]:
    return features.tolist() if hasattr(features, "tolist") else list(features)


def _load_legacy_parts(model_dir: str):
    def load(name):
        return joblib.load(os.path.join(model_dir, name))

    features = _as_list(load("features.pkl"))
    chain = _LegacyChain(features, load("imputer.pkl"), load("scaler.pkl"), load("model.pkl"))
    return features, chain, load("class.pkl")


def load_model(model_dir: str, model_name: str = "Model") -> GeneralPredictor:
    """Load a model directory. Uses pipeline.pkl when present, else the legacy 5 files."""
    if os.path.exists(os.path.join(model_dir, PIPELINE_FILE)):
        with open(os.path.join(model_dir, CONFIG_FILE)) as f:
            config = json.load(f)
        if "features" not in config:
            raise ValueError("config.json must list 'features'")
        pipeline = joblib.load(os.path.join(model_dir, PIPELINE_FILE))
        return GeneralPredictor(
            config["features"], pipeline, config.get("class_names"), model_name, config
        )

    try:
        features, chain, class_mapping = _load_legacy_parts(model_dir)
    except Exception as e:
        raise Exception(f"Error loading model files: {str(e)}")
    return GeneralPredictor(features, chain, class_mapping, model_name)


def convert_legacy_to_pipeline(model_dir: str) -> str:
    """Write pipeline.pkl + config.json from the legacy 5 files in model_dir.

    The new pipeline must give the same probabilities as the legacy files on probe
    inputs (training means, scaled copies, and rows with missing values), otherwise
    nothing is written and ValueError is raised.
    """
    from sklearn.pipeline import Pipeline

    features, chain, class_mapping = _load_legacy_parts(model_dir)
    probes = _probe_inputs(features, chain.imputer)

    try:
        expected = chain.predict_proba(probes)
    except Exception as e:
        raise ValueError(f"Legacy model files do not work together: {e}") from e

    last_error = None
    for output in ("pandas", "default"):
        # Fresh copies each attempt: set_output() changes the step objects in place.
        imputer, scaler, model = copy.deepcopy((chain.imputer, chain.scaler, chain.model))
        if output == "pandas":
            # Imputers fit on numpy arrays have no column names; the legacy engine already
            # assumes features.pkl order, so name them that way to keep names flowing.
            if not hasattr(imputer, "feature_names_in_") and getattr(
                imputer, "n_features_in_", None
            ) == len(features):
                imputer.feature_names_in_ = np.asarray(features, dtype=object)
        pipeline = Pipeline([("imputer", imputer), ("scaler", scaler), ("model", model)])
        if output == "pandas":
            pipeline.set_output(transform="pandas")
        try:
            got = pipeline.predict_proba(probes)
        except Exception as e:
            last_error = e
            continue
        if np.allclose(got, expected, atol=1e-9):
            joblib.dump(pipeline, os.path.join(model_dir, PIPELINE_FILE))
            config = {
                "features": features,
                "class_names": {str(k): str(v) for k, v in dict(class_mapping).items()},
            }
            with open(os.path.join(model_dir, CONFIG_FILE), "w") as f:
                json.dump(config, f, indent=2)
            return os.path.join(model_dir, PIPELINE_FILE)
        last_error = ValueError("pipeline probabilities differ from legacy files")

    raise ValueError(f"Could not build an equivalent pipeline: {last_error}")


def _probe_inputs(features: List[str], imputer: Any) -> pd.DataFrame:
    base = np.asarray(getattr(imputer, "statistics_", np.zeros(len(features))), float)
    rows = [base * s for s in (1.0, 0.5, 1.5, 0.8, 1.2)]
    with_gaps = base.copy()
    with_gaps[::2] = np.nan
    rows.append(with_gaps)
    return pd.DataFrame(rows, columns=features)
