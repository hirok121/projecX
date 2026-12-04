"""Tests for the tabular engine: legacy 5-file format, single-pipeline format, conversion."""

import os

import joblib
import pytest
from sklearn.impute import SimpleImputer

from app.engines.gentabengine import load_model, convert_legacy_to_pipeline
from model_fixtures import (
    FEATURES,
    NEGATIVE,
    POSITIVE,
    make_data as _data,
    write_legacy as _write_legacy,
    write_pipeline as _write_pipeline,
)



# ---------- legacy format ----------


def test_legacy_format_predicts_class_names(tmp_path):
    p = load_model(_write_legacy(tmp_path / "m"), "m")

    assert p.predict(POSITIVE)["prediction_class"] == "pos"
    assert p.predict(NEGATIVE)["prediction_class"] == "neg"


def test_legacy_probabilities_follow_model_class_order_not_position(tmp_path):
    # Labels 1 and 2: the old code looked up class_mapping[0], which does not exist.
    d = _write_legacy(tmp_path / "m", labels=(1, 2), class_map={1: "low", 2: "high"})

    result = load_model(d, "m").predict(POSITIVE)

    assert result["error"] == ""
    assert result["prediction_class"] == "high"
    assert set(result["class_probability"]) == {"low", "high"}


def test_more_than_half_features_missing_is_an_error(tmp_path):
    result = load_model(_write_legacy(tmp_path / "m"), "m").predict({"f1": 1.0})

    assert "Insufficient data" in result["error"]


# ---------- pipeline format ----------


def test_pipeline_format_predicts_with_named_classes(tmp_path):
    result = load_model(_write_pipeline(tmp_path / "m"), "m").predict(POSITIVE)

    assert result["error"] == ""
    assert result["prediction_class"] == "pos"
    assert sum(result["class_probability"].values()) == pytest.approx(1.0)


def test_pipeline_with_string_labels_needs_no_class_names(tmp_path):
    d = _write_pipeline(tmp_path / "m", labels=("healthy", "sick"), class_names=None)

    result = load_model(d, "m").predict(POSITIVE)

    assert result["prediction_class"] == "sick"


def test_pipeline_class_names_list_follows_model_classes(tmp_path):
    d = _write_pipeline(tmp_path / "m", class_names=["neg", "pos"])

    assert load_model(d, "m").predict(NEGATIVE)["prediction_class"] == "neg"


def test_pipeline_exposes_feature_list(tmp_path):
    assert load_model(_write_pipeline(tmp_path / "m"), "m").features == FEATURES


# ---------- conversion ----------


def test_converted_pipeline_gives_identical_probabilities(tmp_path):
    d = _write_legacy(tmp_path / "m")
    legacy = load_model(d, "m")
    inputs = [POSITIVE, NEGATIVE, {"f1": 0.3, "f2": -0.2}, {"f1": 0.1, "f2": 0.0, "f3": 5.0}]
    before = [legacy.predict(x) for x in inputs]

    convert_legacy_to_pipeline(d)
    converted = load_model(d, "m")
    after = [converted.predict(x) for x in inputs]

    assert os.path.exists(os.path.join(d, "pipeline.pkl"))
    for b, a in zip(before, after):
        assert a["prediction_class"] == b["prediction_class"]
        for name, prob in b["class_probability"].items():
            assert a["class_probability"][name] == pytest.approx(prob, abs=1e-9)


def test_conversion_works_when_imputer_was_fit_without_column_names(tmp_path):
    # The HCV notebooks fit the imputer on a numpy array, the scaler/model on DataFrames.
    d = _write_legacy(tmp_path / "m")
    X, _ = _data()
    joblib.dump(SimpleImputer().fit(X.to_numpy()), os.path.join(d, "imputer.pkl"))
    before = load_model(d, "m").predict(POSITIVE)

    convert_legacy_to_pipeline(d)
    after = load_model(d, "m").predict(POSITIVE)

    assert after["error"] == ""
    assert after["class_probability"]["pos"] == pytest.approx(
        before["class_probability"]["pos"], abs=1e-9
    )


def test_conversion_refuses_inconsistent_legacy_files(tmp_path):
    d = _write_legacy(tmp_path / "m")
    joblib.dump(FEATURES + ["f4"], os.path.join(d, "features.pkl"))  # like the diabetes model

    with pytest.raises(ValueError):
        convert_legacy_to_pipeline(d)
    assert not os.path.exists(os.path.join(d, "pipeline.pkl"))
