"""The admin API: one PATCH per resource, one model upload, and no untested model switched on."""

import os

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import connection
from app.models.classifier import Classifier
from app.models.diagnosis import Diagnosis
from app.models.disease import Disease
from app.models.user import User
from app.routers import classifier, disease
from app.routers.auth import get_current_user
from app.services.storage_service import StorageService
from model_fixtures import FEATURES, write_old_format, write_pipeline


@pytest.fixture
def storage(tmp_path, monkeypatch):
    monkeypatch.setattr(StorageService, "BASE_DIR", tmp_path / "storage")
    return tmp_path


@pytest.fixture
def api(storage):
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    tables = [m.__table__ for m in (User, Disease, Classifier, Diagnosis)]
    connection.Base.metadata.create_all(bind=engine, tables=tables)
    Session = sessionmaker(bind=engine)

    def get_test_db():
        with Session() as session:
            yield session

    app = FastAPI()
    app.include_router(disease.router)
    app.include_router(classifier.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    app.dependency_overrides[get_current_user] = lambda: User(is_superuser=True)
    client = TestClient(app)
    client.Session = Session
    return client


def _disease(api, **extra):
    response = api.post("/diseases/", json={"name": "Anemia", **extra})
    assert response.status_code == 200, response.text
    return response.json()


def _classifier(api, modality="Tabular", name="m"):
    diseases = api.get("/diseases/").json()
    disease_id = diseases[0]["id"] if diseases else _disease(api)["id"]
    response = api.post(
        "/classifiers/", json={"name": name, "disease_id": disease_id, "modality": modality}
    )
    assert response.status_code == 200, response.text
    return response.json()


def _upload(api, classifier_id, folder, model="pipeline.pkl", config="config.json", as_name=None):
    with open(os.path.join(folder, model), "rb") as m, open(os.path.join(folder, config), "rb") as c:
        return api.put(
            f"/classifiers/{classifier_id}/model",
            files={"model_file": (as_name or model, m), "config_file": ("config.json", c)},
        )


# ---------- routes ----------


def test_admin_resources_have_one_route_per_job():
    got = {
        f"{method} {route.path}"
        for router in (disease.router, classifier.router)
        for route in router.routes
        for method in route.methods
    }
    assert got == {
        "POST /diseases/", "GET /diseases/", "GET /diseases/{disease_id}",
        "PATCH /diseases/{disease_id}", "DELETE /diseases/{disease_id}",
        "POST /classifiers/", "GET /classifiers/", "GET /classifiers/{classifier_id}",
        "PATCH /classifiers/{classifier_id}", "DELETE /classifiers/{classifier_id}",
        "PUT /classifiers/{classifier_id}/model",
        "PUT /classifiers/{classifier_id}/example-image",
    }


# ---------- diseases ----------


def test_disease_patch_changes_only_what_is_sent_and_null_clears(api):
    created = _disease(api, description="old", category="Oncology")
    url = f"/diseases/{created['id']}"

    off = api.patch(url, json={"is_active": False}).json()
    assert (off["is_active"], off["description"], off["category"]) == (False, "old", "Oncology")

    cleared = api.patch(url, json={"description": None}).json()
    assert (cleared["description"], cleared["category"]) == (None, "Oncology")


@pytest.mark.parametrize("body", [{"name": None}, {"name": ""}, {"is_active": None}])
def test_disease_patch_rejects_emptying_required_fields(api, body):
    created = _disease(api)
    assert api.patch(f"/diseases/{created['id']}", json=body).status_code == 422


def test_disease_modalities_come_from_its_active_models(api, storage):
    created = _disease(api)
    assert created["available_modalities"] == []
    model = _classifier(api)
    url = f"/diseases/{created['id']}"
    assert api.get(url).json()["available_modalities"] == []  # the model is still off

    assert _upload(api, model["id"], write_pipeline(storage / "src")).status_code == 200

    assert api.get(url).json()["available_modalities"] == ["Tabular"]
    assert api.get("/diseases/").json()[0]["available_modalities"] == ["Tabular"]


# ---------- classifiers ----------


def test_classifier_patch_saves_details_and_metrics_together(api):
    model = _classifier(api)
    url = f"/classifiers/{model['id']}"

    saved = api.patch(url, json={
        "origin": "Own lab", "accuracy": 0.9, "auc_roc": 0.95, "training_samples": 100,
        "training_date": "2026-03-01", "feature_metadata": {"f1": {"unit": "mg"}},
    })
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert (body["origin"], body["accuracy"], body["auc_roc"]) == ("Own lab", 0.9, 0.95)
    assert body["training_date"].startswith("2026-03-01")
    assert body["feature_metadata"] == {"f1": {"unit": "mg"}}

    cleared = api.patch(url, json={"accuracy": None}).json()
    assert (cleared["accuracy"], cleared["auc_roc"]) == (None, 0.95)


@pytest.mark.parametrize("body", [{"accuracy": 2}, {"training_samples": -1}, {"name": None}])
def test_classifier_patch_rejects_bad_values(api, body):
    model = _classifier(api)
    assert api.patch(f"/classifiers/{model['id']}", json=body).status_code == 422


def test_model_without_files_cannot_be_switched_on(api):
    model = _classifier(api)
    url = f"/classifiers/{model['id']}"

    response = api.patch(url, json={"is_active": True, "name": "renamed"})

    assert response.status_code == 400
    assert response.json()["detail"] == "This model can't be switched on: no model files have been uploaded."
    after = api.get(url).json()
    assert (after["is_active"], after["name"]) == (False, "m")  # nothing was half-saved


def test_upload_switches_on_a_working_model_and_it_can_be_toggled(api, storage):
    model = _classifier(api)
    url = f"/classifiers/{model['id']}"

    uploaded = _upload(api, model["id"], write_pipeline(storage / "src"))

    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["features"] == FEATURES
    assert uploaded.json()["smoke_test"]["ok"] is True
    assert api.get(url).json()["is_active"] is True
    assert api.patch(url, json={"is_active": False}).json()["is_active"] is False
    assert api.patch(url, json={"is_active": True}).json()["is_active"] is True


def test_untested_model_on_disk_is_tested_when_switched_on(api, storage):
    model = _classifier(api)
    with api.Session() as db:
        row = db.get(Classifier, model["id"])
        write_pipeline(StorageService.get_classifier_directory(row.disease.storage_path, row.model_path))

    response = api.patch(f"/classifiers/{model['id']}", json={"is_active": True})

    assert response.status_code == 200, response.text
    assert response.json()["is_active"] is True


def test_old_format_model_cannot_be_switched_on(api):
    model = _classifier(api)
    with api.Session() as db:
        row = db.get(Classifier, model["id"])
        write_old_format(StorageService.get_classifier_directory(row.disease.storage_path, row.model_path))

    response = api.patch(f"/classifiers/{model['id']}", json={"is_active": True})

    assert response.status_code == 400
    assert "pipeline.pkl" in response.json()["detail"]


def test_upload_rejects_the_wrong_file_type_for_a_tabular_model(api, storage):
    model = _classifier(api)
    src = write_pipeline(storage / "src")

    response = _upload(api, model["id"], src, as_name="model.onnx")

    assert response.status_code == 400
    assert ".pkl" in response.json()["detail"]


def test_example_image_is_only_for_image_models(api):
    model = _classifier(api)
    response = api.put(
        f"/classifiers/{model['id']}/example-image", files={"image": ("a.png", b"x")}
    )
    assert response.status_code == 400


# ---------- deleting ----------


def _model_folder(api, classifier_id):
    with api.Session() as db:
        row = db.get(Classifier, classifier_id)
        return StorageService.get_classifier_directory(row.disease.storage_path, row.model_path)


def test_unused_model_is_deleted_with_its_files(api, storage):
    model = _classifier(api)
    _upload(api, model["id"], write_pipeline(storage / "src"))
    folder = _model_folder(api, model["id"])

    assert api.delete(f"/classifiers/{model['id']}").status_code == 200

    assert api.get(f"/classifiers/{model['id']}").status_code == 404
    assert not folder.exists()


def test_model_with_diagnoses_is_kept_whole_and_still_works(api, storage):
    model = _classifier(api)
    _upload(api, model["id"], write_pipeline(storage / "src"))
    folder = _model_folder(api, model["id"])
    with api.Session() as db:
        db.add(User(id=1, email="p@example.com", full_name="P", hashed_password="x"))
        db.add(Diagnosis(user_id=1, disease_id=model["disease_id"], classifier_id=model["id"], modality="Tabular"))
        db.commit()

    response = api.delete(f"/classifiers/{model['id']}")

    assert response.status_code == 409
    assert "Switch it off" in response.json()["detail"]
    assert api.get(f"/classifiers/{model['id']}").json()["is_active"] is True
    assert (folder / "pipeline.pkl").exists()


# ---------- query counts ----------


def _count_queries(api, path):
    from sqlalchemy import event

    engine = api.Session.kw["bind"]
    seen = []
    listener = lambda *args, **kw: seen.append(1)  # noqa: E731
    event.listen(engine, "before_cursor_execute", listener)
    try:
        response = api.get(path)
    finally:
        event.remove(engine, "before_cursor_execute", listener)
    assert response.status_code == 200, response.text
    return len(seen), response.json()


def test_lists_take_a_fixed_number_of_queries_however_many_rows(api):
    with api.Session() as db:
        for i in range(4):
            d = Disease(name=f"Disease {i}")
            db.add(d)
            db.flush()
            for modality in ("Tabular", "MRI"):
                db.add(Classifier(name=f"m{i}{modality}", disease_id=d.id, modality=modality, is_active=True))
        db.commit()

    disease_queries, diseases = _count_queries(api, "/diseases/")
    classifier_queries, classifiers = _count_queries(api, "/classifiers/")

    assert len(diseases) == 4 and diseases[0]["available_modalities"] == ["MRI", "Tabular"]
    assert len(classifiers) == 8 and classifiers[0]["disease_name"].startswith("Disease")
    assert disease_queries <= 2, disease_queries
    assert classifier_queries <= 2, classifier_queries


@pytest.mark.parametrize("path", ["/diseases/?limit=1000", "/classifiers/?limit=1000"])
def test_list_size_is_capped(api, path):
    assert api.get(path).status_code == 422
