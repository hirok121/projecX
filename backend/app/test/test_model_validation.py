"""Tests for the upload-time smoke test of model directories."""

import json
import os
import warnings

import joblib
import pytest
from sklearn.exceptions import InconsistentVersionWarning

from app.engines.validation import smoke_test, write_model_meta, MODEL_META_FILE
from model_fixtures import FEATURES, write_keras_image_model, write_old_format, write_pipeline


def _make_warned_list(items):
    warnings.warn(
        InconsistentVersionWarning(
            estimator_name="X",
            current_sklearn_version="9.9",
            original_sklearn_version="0.1",
        )
    )
    return list(items)


class ListThatWarnsOnLoad(list):
    """Unpickles like a model saved with another scikit-learn version."""

    def __reduce__(self):
        return (_make_warned_list, (list(self),))


# ---------- tabular ----------


def test_old_format_model_fails_with_what_to_do(tmp_path):
    result = smoke_test(write_old_format(tmp_path / "m"), "tabular")

    assert result["ok"] is False
    assert "pipeline.pkl" in result["error"]


def test_working_pipeline_model_passes(tmp_path):
    assert smoke_test(write_pipeline(tmp_path / "m"), "tabular")["ok"] is True


def test_feature_mismatch_fails_with_reason(tmp_path):
    d = write_pipeline(tmp_path / "m")
    with open(os.path.join(d, "config.json"), "w") as f:  # one more input than the model knows
        json.dump({"features": FEATURES + ["f4"]}, f)

    result = smoke_test(d, "tabular")

    assert result["ok"] is False
    assert result["error"]


def test_missing_files_fail_instead_of_raising(tmp_path):
    d = write_pipeline(tmp_path / "m")
    os.remove(os.path.join(d, "config.json"))

    result = smoke_test(d, "tabular")

    assert result["ok"] is False
    assert "config.json" in result["error"]


def test_expected_class_from_config_is_checked(tmp_path):
    good = write_pipeline(
        tmp_path / "good",
        extra_config={"smoke_test": {"input": {"f1": 2, "f2": 1, "f3": 0}, "expected_class": "pos"}},
    )
    bad = write_pipeline(
        tmp_path / "bad",
        extra_config={"smoke_test": {"input": {"f1": 2, "f2": 1, "f3": 0}, "expected_class": "neg"}},
    )

    assert smoke_test(good, "tabular")["ok"] is True
    result = smoke_test(bad, "tabular")
    assert result["ok"] is False
    assert "expected" in result["error"]


def test_version_mismatch_warnings_are_reported(tmp_path):
    d = write_pipeline(tmp_path / "m")
    path = os.path.join(d, "pipeline.pkl")
    pipeline = joblib.load(path)
    pipeline.saved_with_ = ListThatWarnsOnLoad(FEATURES)
    joblib.dump(pipeline, path)

    result = smoke_test(d, "tabular")

    assert result["ok"] is True
    assert any("version 0.1" in w for w in result["warnings"])


def test_installed_library_versions_are_recorded(tmp_path):
    result = smoke_test(write_pipeline(tmp_path / "m"), "tabular")

    assert "scikit-learn" in result["versions"]
    assert "numpy" in result["versions"]


def test_meta_file_is_written_next_to_model(tmp_path):
    d = write_pipeline(tmp_path / "m")
    result = smoke_test(d, "tabular")

    write_model_meta(d, result)

    with open(os.path.join(d, MODEL_META_FILE)) as f:
        assert json.load(f)["ok"] is True


# ---------- image ----------


def test_working_image_model_passes(tmp_path):
    pytest.importorskip("tensorflow")
    result = smoke_test(write_keras_image_model(tmp_path / "img"), "MRI")

    assert result["ok"] is True
    assert result["prediction"] in {"a", "b"}
    assert "tensorflow" in result["versions"]


def test_image_model_with_wrong_class_count_fails(tmp_path):
    pytest.importorskip("tensorflow")
    d = write_keras_image_model(tmp_path / "img", class_names=("a", "b", "c"), n_outputs=2)

    result = smoke_test(d, "MRI")

    assert result["ok"] is False
    assert "class_names" in result["error"]
