"""Uploaded images live on the server's own volume: scans private, blog and example images public."""

import shutil
from collections import namedtuple

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.db import connection
from app.models.blog import Blog
from app.models.classifier import Classifier, ModalityType
from app.models.diagnosis import Diagnosis, DiagnosisStatus
from app.models.disease import Disease
from app.models.user import User
from app.routers import blog, classifier, diagnosis, files
from app.routers.auth import get_current_user
from app.services import file_storage
from app.services.diagnosis_service import DiagnosisService
from app.services.storage_service import StorageService
from model_fixtures import write_keras_image_model


@compiles(ARRAY, "sqlite")
def _array_as_json(type_, compiler, **kw):  # SQLite has no ARRAY type
    return "JSON"


PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
JPG = b"\xff\xd8\xff\xe0" + b"0" * 64

OWNER = User(id=1, email="owner@example.com", full_name="Owner")
OTHER = User(id=2, email="other@example.com", full_name="Other")
ADMIN = User(id=3, email="admin@example.com", full_name="Admin", is_superuser=True)


@pytest.fixture
def app_client(tmp_path, monkeypatch):
    monkeypatch.setattr(StorageService, "BASE_DIR", tmp_path / "volume")
    monkeypatch.setattr(settings, "ml_models_path", str(tmp_path / "volume"))
    monkeypatch.setattr(settings, "uploads_min_free_mb", 0)
    monkeypatch.setattr(DiagnosisService, "run_in_background", staticmethod(lambda _id: None))

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    tables = [m.__table__ for m in (User, Disease, Classifier, Diagnosis, Blog)]
    connection.Base.metadata.create_all(bind=engine, tables=tables)
    Session = sessionmaker(bind=engine)
    with Session() as db:
        for u in (OWNER, OTHER, ADMIN):
            db.add(User(id=u.id, email=u.email, full_name=u.full_name, hashed_password="x"))
        db.add(Disease(id=1, name="Pneumonia", storage_path="dis"))
        db.add(Classifier(id=1, name="xray", disease_id=1, modality=ModalityType.XRAY,
                          model_path="clf", is_active=True))
        db.add(Classifier(id=2, name="off", disease_id=1, modality=ModalityType.XRAY,
                          model_path="clf2", is_active=False))
        db.commit()

    def get_test_db():
        with Session() as session:
            yield session

    app = FastAPI()
    for module in (diagnosis, files, classifier, blog):
        app.include_router(module.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    client = TestClient(app)
    client.Session = Session
    client.volume = tmp_path / "volume"
    client.viewer = OWNER
    app.dependency_overrides[get_current_user] = lambda: client.viewer
    return client


def _stored_files(client):
    root = client.volume / "uploads"
    return sorted(p for p in root.rglob("*") if p.is_file()) if root.exists() else []


def _diagnose(client, name="scan.png", data=PNG, classifier_id=1):
    return client.post("/diagnosis/", data={"classifier_id": classifier_id},
                       files={"input_file": (name, data, "image/png")})


def _saved(client, diagnosis_id):
    with client.Session() as db:
        return db.get(Diagnosis, diagnosis_id).input_file


# ---------- patient scans ----------


def test_a_scan_is_saved_on_the_volume_not_at_a_public_address(app_client):
    response = _diagnose(app_client)
    assert response.status_code == 200, response.text

    reference = _saved(app_client, response.json()["id"])
    assert reference.startswith("diagnosis/user_1/") and reference.endswith(".png")
    assert [p.read_bytes() for p in _stored_files(app_client)] == [PNG]
    assert app_client.get(f"/files/{reference}").status_code == 404


@pytest.mark.parametrize("viewer, status", [(OWNER, 200), (ADMIN, 200), (OTHER, 404)])
def test_only_the_owner_and_admins_can_read_a_scan(app_client, viewer, status):
    diagnosis_id = _diagnose(app_client).json()["id"]
    app_client.viewer = viewer

    response = app_client.get(f"/diagnosis/{diagnosis_id}/image")

    assert response.status_code == status
    if status == 200:
        assert response.content == PNG
        assert response.headers["content-type"] == "image/png"
        assert response.headers["x-content-type-options"] == "nosniff"
        # not kept by the browser: on a shared computer it could be reopened after signing out
        assert response.headers["cache-control"] == "private, no-store"


def test_a_visitor_cannot_read_a_scan(app_client):
    diagnosis_id = _diagnose(app_client).json()["id"]
    app_client.app.dependency_overrides.pop(get_current_user)

    assert app_client.get(f"/diagnosis/{diagnosis_id}/image").status_code in (401, 403)


def test_a_scan_that_was_stored_elsewhere_before_is_reported_missing(app_client):
    with app_client.Session() as db:
        db.add(Diagnosis(id=50, user_id=1, disease_id=1, classifier_id=1, modality="X-Ray",
                         input_file="https://old.example.com/scan.png",
                         status=DiagnosisStatus.COMPLETED))
        db.commit()

    assert app_client.get("/diagnosis/50/image").status_code == 404


def test_a_refused_diagnosis_leaves_no_file_behind(app_client):
    response = _diagnose(app_client, classifier_id=2)  # switched off

    assert response.status_code == 400
    assert _stored_files(app_client) == []


@pytest.mark.parametrize("name, data", [
    ("page.png", b"<html><script>alert(1)</script></html>"),
    ("vector.svg", b"<svg xmlns='http://www.w3.org/2000/svg'/>"),
    ("noextension", PNG),
])
def test_only_real_images_are_accepted(app_client, name, data):
    response = _diagnose(app_client, name=name, data=data)

    assert response.status_code == 400, response.text
    assert _stored_files(app_client) == []


def test_an_image_over_the_limit_is_refused(app_client, monkeypatch):
    monkeypatch.setattr(settings, "max_file_size", 32)

    response = _diagnose(app_client)

    assert response.status_code == 413, response.text
    assert _stored_files(app_client) == []


def test_uploads_stop_before_the_volume_fills_up(app_client, monkeypatch):
    usage = namedtuple("usage", "total used free")
    monkeypatch.setattr(settings, "uploads_min_free_mb", 100)
    monkeypatch.setattr(shutil, "disk_usage", lambda _p: usage(500_000_000, 450_000_000, 50_000_000))

    response = _diagnose(app_client)

    assert response.status_code == 507, response.text
    assert "full" in response.json()["detail"].lower()
    assert _stored_files(app_client) == []


def test_a_stored_scan_can_be_predicted(app_client, monkeypatch):
    pytest.importorskip("tensorflow")
    import cv2
    import numpy as np

    write_keras_image_model(app_client.volume / "dis" / "clf")
    ok, encoded = cv2.imencode(".png", np.full((16, 16, 3), 120, np.uint8))
    diagnosis_id = _diagnose(app_client, data=encoded.tobytes()).json()["id"]
    monkeypatch.setattr(DiagnosisService, "_send_completion_notifications", staticmethod(lambda *a: None))

    with app_client.Session() as db:
        DiagnosisService.process_diagnosis(db, diagnosis_id)
        result = db.get(Diagnosis, diagnosis_id)
        assert result.status == DiagnosisStatus.COMPLETED, result.error_message
        assert result.prediction in ("a", "b")


# ---------- public images ----------


@pytest.mark.parametrize("reference", [
    "blogs/..%2F..%2Fsecret.png",
    "blogs/%2E%2E/%2E%2E/secret.png",
    "logs/app.log",
])
def test_the_public_route_never_leaves_the_public_folders(app_client, reference):
    app_client.volume.mkdir(parents=True, exist_ok=True)
    (app_client.volume / "secret.png").write_bytes(PNG)

    assert app_client.get(f"/files/{reference}").status_code == 404


def test_storage_refuses_a_path_outside_its_folder(app_client):
    for reference in ("blogs/../../secret.png", "/etc/passwd", "blogs\\..\\..\\secret.png", ""):
        assert file_storage.local_path(reference) is None, reference


def test_an_example_image_is_public_and_replaced_and_removed_with_its_model(app_client):
    app_client.viewer = ADMIN
    first = app_client.put("/classifiers/1/example-image", files={"image": ("a.png", PNG, "image/png")})
    assert first.status_code == 200, first.text
    first_url = first.json()["example_image_url"]
    assert first_url.startswith("/files/classifiers/1/")
    assert app_client.get(first_url).content == PNG

    second_url = app_client.put(
        "/classifiers/1/example-image", files={"image": ("b.jpg", JPG, "image/jpeg")}
    ).json()["example_image_url"]
    assert app_client.get(first_url).status_code == 404
    assert app_client.get(second_url).content == JPG

    assert app_client.delete("/classifiers/1").status_code == 200
    assert _stored_files(app_client) == []


def test_a_blog_image_is_public_and_replaced_and_removed_with_its_post(app_client):
    app_client.viewer = ADMIN
    created = app_client.post("/blogs/", data={"title": "Hello", "content": "text"},
                              files={"image": ("cover photo (1).png", PNG, "image/png")})
    assert created.status_code in (200, 201), created.text
    blog_id, first_url = created.json()["id"], created.json()["image_url"]
    assert first_url.startswith("/files/blogs/")
    assert app_client.get(first_url).content == PNG

    updated = app_client.put(f"/blogs/{blog_id}", files={"image": ("n.jpg", JPG, "image/jpeg")})
    assert updated.status_code == 200, updated.text
    second_url = updated.json()["image_url"]
    assert app_client.get(first_url).status_code == 404
    assert app_client.get(second_url).content == JPG

    assert app_client.delete(f"/blogs/{blog_id}").status_code == 204
    assert _stored_files(app_client) == []


def test_a_refused_blog_image_gets_a_clear_answer(app_client):
    app_client.viewer = ADMIN
    response = app_client.post("/blogs/", data={"title": "Bad", "content": "text"},
                               files={"image": ("x.png", b"not an image", "image/png")})

    assert response.status_code == 400
    assert "image" in response.json()["detail"].lower()
    assert _stored_files(app_client) == []


def test_editing_a_post_without_a_new_image_keeps_everything_else(app_client):
    app_client.viewer = ADMIN
    created = app_client.post("/blogs/", data={"title": "Keep", "content": "text"},
                              files={"image": ("a.png", PNG, "image/png")}).json()

    updated = app_client.put(f"/blogs/{created['id']}", data={"summary": "new"})

    assert updated.status_code == 200, updated.text
    assert updated.json()["image_url"] == created["image_url"]
    assert updated.json()["title"] == "Keep"
    assert app_client.get(created["image_url"]).status_code == 200
