"""Which routes exist, and which of them need an admin."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import connection
from app.models.classifier import Classifier
from app.models.disease import Disease
from app.models.user import User
from app.routers import classifier, disease
from app.routers.auth import get_current_user
from app.services.storage_service import StorageService

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
WRITE_ROUTES = sorted(
    (method, route.path.replace("{disease_id}", "999").replace("{classifier_id}", "999"))
    for router in (disease.router, classifier.router)
    for route in router.routes
    for method in route.methods & WRITE_METHODS
)


@pytest.fixture
def api(tmp_path, monkeypatch):
    """The disease and classifier routers on a throwaway database and storage folder."""
    monkeypatch.setattr(StorageService, "BASE_DIR", tmp_path / "storage")
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    connection.Base.metadata.create_all(
        bind=engine, tables=[User.__table__, Disease.__table__, Classifier.__table__]
    )
    Session = sessionmaker(bind=engine)

    def get_test_db():
        session = Session()
        try:
            yield session
        finally:
            session.close()

    app = FastAPI()
    app.include_router(disease.router)
    app.include_router(classifier.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    return app


def _sign_in(app, **flags):
    app.dependency_overrides[get_current_user] = lambda: User(email="u@example.com", **flags)


# ---------- writes need an admin ----------


def test_there_are_write_routes_to_check():
    assert len(WRITE_ROUTES) >= 8


@pytest.mark.parametrize("method,path", WRITE_ROUTES)
def test_write_route_rejects_anonymous(api, method, path):
    assert TestClient(api).request(method, path).status_code in (401, 403)


@pytest.mark.parametrize("method,path", WRITE_ROUTES)
def test_write_route_rejects_ordinary_user(api, method, path):
    _sign_in(api, is_staff=False, is_superuser=False)
    response = TestClient(api).request(method, path)
    assert response.status_code == 403
    assert response.json()["detail"] == "Admin access required"


@pytest.mark.parametrize("flags", [{"is_staff": True}, {"is_superuser": True}])
def test_admin_can_create_a_disease(api, flags):
    _sign_in(api, **flags)
    response = TestClient(api).post(
        "/diseases/", json={"name": "Anemia"}
    )
    assert response.status_code == 200, response.text


@pytest.mark.parametrize("path", ["/diseases/", "/classifiers/"])
def test_lists_stay_public(api, path):
    assert TestClient(api).get(path).status_code == 200


# ---------- the list carries what a model card shows ----------


def test_list_includes_the_details_shown_on_a_model_card(api):
    _sign_in(api, is_superuser=True)
    client = TestClient(api)
    disease_id = client.post(
        "/diseases/", json={"name": "Anemia"}
    ).json()["id"]
    created = client.post(
        "/classifiers/",
        json={"name": "m", "disease_id": disease_id, "modality": "Tabular",
              "model_type": "RandomForest", "version": "v2", "title": "Screening model"},
    ).json()
    client.patch(
        f"/classifiers/{created['id']}",
        json={"precision": 0.9, "recall": 0.8, "f1_score": 0.85, "training_samples": 455,
              "training_date": "2026-03-01T00:00:00"},
    )

    row = client.get("/classifiers/").json()[0]

    assert (row["model_type"], row["version"], row["title"]) == ("RandomForest", "v2", "Screening model")
    assert (row["precision"], row["recall"], row["f1_score"]) == (0.9, 0.8, 0.85)
    assert row["training_samples"] == 455
    assert row["training_date"].startswith("2026-03-01")
    for key in ("auc_roc", "sensitivity", "specificity", "example_image_url"):
        assert key in row, key


def test_model_author_and_origin_are_saved_listed_and_editable(api):
    _sign_in(api, is_superuser=True)
    client = TestClient(api)
    disease_id = client.post(
        "/diseases/", json={"name": "Anemia"}
    ).json()["id"]
    created = client.post(
        "/classifiers/",
        json={"name": "m", "disease_id": disease_id, "modality": "Tabular",
              "authors": "A. Researcher", "origin": "Published paper"},
    ).json()

    assert created["origin"] == "Published paper"
    row = client.get("/classifiers/").json()[0]
    assert (row["authors"], row["origin"]) == ("A. Researcher", "Published paper")

    client.patch(f"/classifiers/{created['id']}", json={"origin": "Own lab"})
    assert client.get(f"/classifiers/{created['id']}").json()["origin"] == "Own lab"


# ---------- removed routes ----------


# Run in a separate process: importing app.main registers every model on the shared Base
# (including Postgres-only columns), which would break other tests' SQLite databases.
LIST_ROUTES = """
import json
from app.db import connection
connection.init_db = lambda: None  # never create tables on the configured database
from app.main import app
print("ROUTES=" + json.dumps(sorted({route.path for route in app.routes})))
"""


@pytest.fixture(scope="module")
def app_paths():
    env = {"GROQ_API_KEY": "dummy-for-import", **os.environ, "PYTHONIOENCODING": "utf-8"}
    run = subprocess.run(
        [sys.executable, "-c", LIST_ROUTES],
        cwd=Path(__file__).resolve().parents[2],
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=300,
    )
    lines = [line for line in run.stdout.splitlines() if line.startswith("ROUTES=")]
    assert lines, run.stderr[-2000:]
    return set(json.loads(lines[-1][len("ROUTES="):]))


def test_debug_logs_route_is_removed(app_paths):
    assert "/debug/logs" not in app_paths


def test_duplicate_admin_diagnosis_routes_are_removed(app_paths):
    assert not [p for p in app_paths if p.startswith("/admin/diagnosis")]


def test_classifiers_by_disease_route_is_removed(app_paths):
    assert "/classifiers/by-disease/{disease_id}" not in app_paths
    assert "/classifiers/" in app_paths
