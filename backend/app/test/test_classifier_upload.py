"""Upload flow: files are saved, smoke-tested, and the classifier is only activated if the test passes."""

import io
import json
import os

import pytest
from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.connection import Base
from app.models.classifier import Classifier, ModalityType
from app.models.disease import Disease
from app.services.classifier_service import ClassifierService
from app.services.storage_service import StorageService
from app.engines.validation import MODEL_META_FILE
from model_fixtures import FEATURES, write_keras_image_model, write_legacy, write_pipeline


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(StorageService, "BASE_DIR", tmp_path / "storage")
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


def _classifier(db, modality=ModalityType.TABULAR):
    disease = Disease(name=f"d-{modality.value}", available_modalities=[modality.value])
    db.add(disease)
    db.commit()
    clf = Classifier(name="c", disease_id=disease.id, modality=modality, is_active=False)
    db.add(clf)
    db.commit()
    return clf


def _upload(path, name=None):
    with open(path, "rb") as f:
        return UploadFile(file=io.BytesIO(f.read()), filename=name or os.path.basename(path))


def _model_dir(clf):
    return StorageService.get_classifier_directory(clf.disease.storage_path, clf.model_path)


# ---------- legacy 5-file upload is gone (legacy models on disk still load) ----------


def test_legacy_upload_routes_are_removed():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.routers import classifier

    app = FastAPI()
    app.include_router(classifier.router)
    client = TestClient(app)
    pkl = {"features_file": ("features.pkl", b"x")}

    assert client.post("/classifiers/1/upload-model-files", files=pkl).status_code in (404, 405)
    assert client.post("/classifiers/extract-features-from-file", files=pkl).status_code in (404, 405)
    assert client.post("/classifiers/1/extract-features").status_code in (404, 405)


def test_legacy_upload_service_methods_are_removed():
    for name in ("upload_model_files", "extract_features_from_file", "extract_features_from_pkl"):
        assert not hasattr(ClassifierService, name), name


# ---------- single-pipeline upload ----------


def test_pipeline_upload_activates_and_records_meta(db, tmp_path):
    clf = _classifier(db)
    src = write_pipeline(tmp_path / "src")

    result = ClassifierService.upload_pipeline_files(
        db=db,
        classifier_id=clf.id,
        pipeline_file=_upload(os.path.join(src, "pipeline.pkl")),
        config_file=_upload(os.path.join(src, "config.json")),
    )

    db.refresh(clf)
    assert clf.is_active is True
    assert clf.required_features == FEATURES
    assert result["smoke_test"]["ok"] is True
    assert (_model_dir(clf) / MODEL_META_FILE).exists()


def test_broken_pipeline_upload_is_rejected_and_stays_inactive(db, tmp_path):
    clf = _classifier(db)
    src = write_pipeline(tmp_path / "src")
    with open(os.path.join(src, "config.json"), "w") as f:  # features the pipeline never saw
        json.dump({"features": ["a", "b", "c"]}, f)

    with pytest.raises(HTTPException) as err:
        ClassifierService.upload_pipeline_files(
            db=db,
            classifier_id=clf.id,
            pipeline_file=_upload(os.path.join(src, "pipeline.pkl")),
            config_file=_upload(os.path.join(src, "config.json")),
        )

    db.refresh(clf)
    assert err.value.status_code == 400
    assert "test prediction" in err.value.detail
    assert clf.is_active is False


def test_pipeline_upload_replaces_old_legacy_files(db, tmp_path):
    clf = _classifier(db)
    write_legacy(_model_dir(clf))  # an existing model uploaded before this change
    src = write_pipeline(tmp_path / "src")

    ClassifierService.upload_pipeline_files(
        db=db,
        classifier_id=clf.id,
        pipeline_file=_upload(os.path.join(src, "pipeline.pkl")),
        config_file=_upload(os.path.join(src, "config.json")),
    )

    assert not (_model_dir(clf) / "model.pkl").exists()
    assert (_model_dir(clf) / "pipeline.pkl").exists()


def test_pipeline_config_without_features_is_rejected(db, tmp_path):
    clf = _classifier(db)
    src = write_pipeline(tmp_path / "src")
    bad_config = tmp_path / "bad.json"
    bad_config.write_text(json.dumps({"class_names": ["neg", "pos"]}))

    with pytest.raises(HTTPException) as err:
        ClassifierService.upload_pipeline_files(
            db=db,
            classifier_id=clf.id,
            pipeline_file=_upload(os.path.join(src, "pipeline.pkl")),
            config_file=_upload(str(bad_config), "config.json"),
        )

    db.refresh(clf)
    assert err.value.status_code == 400
    assert "features" in err.value.detail
    assert clf.is_active is False


# ---------- image upload ----------


def test_image_upload_with_wrong_class_count_is_rejected(db, tmp_path):
    pytest.importorskip("tensorflow")
    clf = _classifier(db, ModalityType.MRI)
    src = write_keras_image_model(tmp_path / "src", class_names=("a", "b", "c"), n_outputs=2)

    with pytest.raises(HTTPException) as err:
        ClassifierService.upload_image_model_file(
            db=db,
            classifier_id=clf.id,
            model_file=_upload(os.path.join(src, "model.keras")),
            config_file=_upload(os.path.join(src, "config.json")),
        )

    db.refresh(clf)
    assert err.value.status_code == 400
    assert clf.is_active is False


def test_image_upload_removes_previous_model_file(db, tmp_path):
    pytest.importorskip("tensorflow")
    clf = _classifier(db, ModalityType.MRI)
    old = _model_dir(clf)
    old.mkdir(parents=True)
    (old / "model.onnx").write_bytes(b"old model")
    src = write_keras_image_model(tmp_path / "src")

    ClassifierService.upload_image_model_file(
        db=db,
        classifier_id=clf.id,
        model_file=_upload(os.path.join(src, "model.keras")),
        config_file=_upload(os.path.join(src, "config.json")),
    )

    db.refresh(clf)
    assert clf.is_active is True
    assert not (old / "model.onnx").exists()
