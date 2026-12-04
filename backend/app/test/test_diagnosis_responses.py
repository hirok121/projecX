"""The three diagnosis read routes return the same record shape."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import connection
from app.models.classifier import Classifier, ModalityType
from app.models.diagnosis import Diagnosis, DiagnosisStatus
from app.models.disease import Disease
from app.models.user import User
from app.routers import diagnosis
from app.routers.auth import get_current_user

EXPECTED = {
    "user_id": 1,
    "disease_id": 1,
    "classifier_id": 1,
    "modality": "Tabular",
    "name": "Test Patient",
    "age": 45,
    "sex": "Female",
    "input_file": None,
    "input_data": {"f1": 1.0},
    "prediction": "pos",
    "confidence": 0.9,
    "probabilities": {"pos": 0.9, "neg": 0.1},
    "status": "completed",
    "error_message": None,
    "processing_time": 0.5,
    "started_at": None,
    "completed_at": None,
    "disease_name": "Anemia",
    "disease_description": "About the disease",
    "disease_blog_link": "https://example.org/disease",
    "classifier_name": "Model A",
    "classifier_title": "Model A",
    "classifier_description": "About the model",
    "classifier_blog_link": "https://example.org/model",
    "classifier_paper_link": "https://example.org/paper",
}


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    tables = [m.__table__ for m in (User, Disease, Classifier, Diagnosis)]
    connection.Base.metadata.create_all(bind=engine, tables=tables)
    Session = sessionmaker(bind=engine)

    with Session() as db:
        db.add(User(id=1, email="u@example.com", full_name="U", hashed_password="x"))
        db.add(Disease(id=1, name="Anemia", description="About the disease",
                       blog_link="https://example.org/disease"))
        db.add(Classifier(id=1, name="Model A", title="Ignored title", disease_id=1,
                          modality=ModalityType.TABULAR, description="About the model",
                          blog_link="https://example.org/model",
                          paper_link="https://example.org/paper"))
        db.add(Diagnosis(id=1, user_id=1, disease_id=1, classifier_id=1, modality="Tabular",
                         name="Test Patient", age=45, sex="Female", input_data={"f1": 1.0},
                         prediction="pos", confidence=0.9,
                         probabilities={"pos": 0.9, "neg": 0.1},
                         status=DiagnosisStatus.COMPLETED, processing_time=0.5))
        db.commit()

    def get_test_db():
        with Session() as session:
            yield session

    app = FastAPI()
    app.include_router(diagnosis.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    app.dependency_overrides[get_current_user] = lambda: User(id=1, is_superuser=True)
    return TestClient(app)


@pytest.mark.parametrize("path", ["/diagnosis/1", "/diagnosis/", "/diagnosis/admin/all"])
def test_read_routes_return_the_full_record(client, path):
    response = client.get(path)
    assert response.status_code == 200, response.text
    body = response.json()
    record = body[0] if isinstance(body, list) else body

    assert record.pop("id") == 1
    assert record.pop("created_at")
    assert record == EXPECTED
