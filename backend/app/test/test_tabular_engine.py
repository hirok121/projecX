"""Tests for the tabular engine: a fitted sklearn pipeline plus config.json."""

import pytest

from app.engines.gentabengine import load_model
from model_fixtures import (
    FEATURES,
    NEGATIVE,
    POSITIVE,
    write_old_format,
    write_pipeline as _write_pipeline,
)


def test_the_old_five_file_format_is_refused_with_what_to_do(tmp_path):
    with pytest.raises(FileNotFoundError, match="Upload this model again.*pipeline"):
        load_model(write_old_format(tmp_path / "m"), "m")


def test_class_names_follow_model_labels_not_positions(tmp_path):
    d = _write_pipeline(tmp_path / "m", labels=(1, 2), class_names={"1": "low", "2": "high"})

    result = load_model(d, "m").predict(POSITIVE)

    assert result["error"] == ""
    assert result["prediction_class"] == "high"
    assert set(result["class_probability"]) == {"low", "high"}


def test_more_than_half_features_missing_is_an_error(tmp_path):
    result = load_model(_write_pipeline(tmp_path / "m"), "m").predict({"f1": 1.0})

    assert "Insufficient data" in result["error"]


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
