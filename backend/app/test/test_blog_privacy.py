"""Drafts and author emails are private: only the author and admins see drafts."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import connection
from app.models.blog import Blog
from app.models.user import User
from app.routers import blog
from app.routers.dependencies import get_optional_user


@compiles(ARRAY, "sqlite")
def _array_as_json(type_, compiler, **kw):  # SQLite has no ARRAY type
    return "JSON"


AUTHOR = User(id=1, email="author@example.com", full_name="Author")
OTHER = User(id=2, email="other@example.com", full_name="Other")
ADMIN = User(id=3, email="admin@example.com", full_name="Admin", is_staff=True)


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    connection.Base.metadata.create_all(bind=engine, tables=[User.__table__, Blog.__table__])
    Session = sessionmaker(bind=engine)
    with Session() as db:
        for u in (AUTHOR, OTHER, ADMIN):
            db.add(User(id=u.id, email=u.email, full_name=u.full_name, hashed_password="x"))
        db.add(Blog(title="Live", slug="live", author_id=1, content="text", published=True))
        db.add(Blog(title="Draft", slug="draft", author_id=1, content="secret", published=False))
        db.commit()

    def get_test_db():
        with Session() as session:
            yield session

    app = FastAPI()
    app.include_router(blog.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    test_client = TestClient(app)
    test_client.viewer = None
    app.dependency_overrides[get_optional_user] = lambda: test_client.viewer
    return test_client


def _titles(client, viewer, **params):
    client.viewer = viewer
    response = client.get("/blogs/", params=params)
    assert response.status_code == 200, response.text
    return sorted(b["title"] for b in response.json()), response.json()


def test_visitors_see_only_published_posts_and_no_emails(client):
    titles, body = _titles(client, None)
    assert titles == ["Live"]
    assert all(b["author_email"] is None for b in body)


@pytest.mark.parametrize("viewer,expected", [(None, ["Live"]), (OTHER, ["Live"]), (AUTHOR, ["Draft", "Live"]), (ADMIN, ["Draft", "Live"])])
def test_drafts_are_listed_only_for_their_author_and_admins(client, viewer, expected):
    assert _titles(client, viewer, author_id=1)[0] == expected


def test_asking_for_drafts_does_not_reveal_others_drafts(client):
    assert _titles(client, OTHER, published=False)[0] == []


@pytest.mark.parametrize("viewer,status", [(None, 404), (OTHER, 404), (AUTHOR, 200), (ADMIN, 200)])
def test_a_draft_opens_only_for_its_author_and_admins(client, viewer, status):
    client.viewer = viewer
    response = client.get("/blogs/draft")
    assert response.status_code == status
    if status == 200:
        assert response.json()["author_email"] is None
