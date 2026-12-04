"""Tests for the upload-time smoke test of model directories."""

import json
import os
import warnings

import joblib
import pytest
from sklearn.exceptions import InconsistentVersionWarning

from app.engines.validation import smoke_test, write_model_meta, MODEL_META_FILE
from model_fixtures import FEATURES, write_keras_image_model, write_legacy, write_pipeline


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


def test_working_legacy_model_passes(tmp_path):
    result = smoke_test(write_legacy(tmp_path / "m"), "tabular")

    assert result["ok"] is True
    assert result["error"] == ""
    assert result["prediction"] in {"neg", "pos"}


def test_working_pipeline_model_passes(tmp_path):
    assert smoke_test(write_pipeline(tmp_path / "m"), "tabular")["ok"] is True


def test_feature_mismatch_fails_with_reason(tmp_path):
    d = write_legacy(tmp_path / "m")
    joblib.dump(FEATURES + ["f4"], os.path.join(d, "features.pkl"))  # like the diabetes model

    result = smoke_test(d, "tabular")

    assert result["ok"] is False
    assert result["error"]


def test_missing_files_fail_instead_of_raising(tmp_path):
    d = write_legacy(tmp_path / "m")
    os.remove(os.path.join(d, "imputer.pkl"))

    result = smoke_test(d, "tabular")

    assert result["ok"] is False
    assert "imputer.pkl" in result["error"]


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
    d = write_legacy(tmp_path / "m")
    joblib.dump(ListThatWarnsOnLoad(FEATURES), os.path.join(d, "features.pkl"))

    result = smoke_test(d, "tabular")

    assert result["ok"] is True
    assert any("version 0.1" in w for w in result["warnings"])


def test_installed_library_versions_are_recorded(tmp_path):
    result = smoke_test(write_legacy(tmp_path / "m"), "tabular")

    assert "scikit-learn" in result["versions"]
    assert "numpy" in result["versions"]


def test_meta_file_is_written_next_to_model(tmp_path):
    d = write_legacy(tmp_path / "m")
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
