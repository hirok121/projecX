"""The AI assistant on Gemini: the HTTP client, text chat and file attachments."""

import asyncio
import base64
import io
import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, settings
from app.db import connection
from app.models.chat import Chat
from app.models.message import Message
from app.models.user import User
from app.routers import aiassistant
from app.routers.auth import get_current_user
from app.services import gemini_client

KEY = "test-key-123"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", KEY)
    monkeypatch.setattr(settings, "gemini_model", "primary")
    monkeypatch.setattr(settings, "gemini_fallback_models", ["backup"])


def _ok(text):
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def _ask(handler):
    return asyncio.run(
        gemini_client.generate(
            [{"role": "user", "parts": [{"text": "hi"}]}], transport=httpx.MockTransport(handler)
        )
    )


# ---------- settings ----------


def test_gemini_key_is_read_and_unknown_env_lines_do_not_stop_startup(tmp_path, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    env = tmp_path / ".env"
    env.write_text("Gemini_API_KEY=abc\nGROQ_API_KEY=old\nSOMETHING_ELSE=1\n")
    assert Settings(_env_file=str(env)).gemini_api_key == "abc"


# ---------- client ----------


def test_client_sends_the_key_in_a_header_and_returns_the_text():
    seen = {}

    def handler(request):
        seen["url"], seen["key"] = str(request.url), request.headers.get("x-goog-api-key")
        return _ok("hello")

    reply = _ask(handler)
    assert (reply.text, reply.model) == ("hello", "primary")
    assert seen["key"] == KEY and KEY not in seen["url"]


@pytest.mark.parametrize("status", [404, 429, 500, 503])
def test_client_falls_back_when_a_model_is_unavailable(status):
    def handler(request):
        return httpx.Response(status, json={}) if "primary" in str(request.url) else _ok("from backup")

    assert _ask(handler).model == "backup"


def test_client_falls_back_after_a_timeout():
    def handler(request):
        if "primary" in str(request.url):
            raise httpx.ReadTimeout("slow", request=request)
        return _ok("ok")

    assert _ask(handler).model == "backup"


def test_client_does_not_retry_a_rejected_key_and_never_repeats_it():
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(403, json={"error": {"message": f"bad key {KEY}"}})

    with pytest.raises(gemini_client.GeminiError) as err:
        _ask(handler)
    assert len(calls) == 1
    assert "API key" in err.value.user_message
    assert KEY not in str(err.value) + err.value.user_message


def test_client_says_busy_when_every_model_is():
    with pytest.raises(gemini_client.GeminiError) as err:
        _ask(lambda request: httpx.Response(503, json={}))
    assert "busy" in err.value.user_message


def test_client_needs_a_key(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", None)
    with pytest.raises(gemini_client.GeminiError) as err:
        _ask(lambda request: _ok("x"))
    assert "isn't set up" in err.value.user_message


def test_client_reports_an_empty_answer():
    with pytest.raises(gemini_client.GeminiError):
        _ask(lambda request: httpx.Response(200, json={"candidates": [{"finishReason": "SAFETY"}]}))


# ---------- routes ----------


class FakeGemini:
    def __init__(self):
        self.calls, self.fail = [], False

    async def __call__(self, contents, *, system=None, response_schema=None, transport=None):
        self.calls.append({"contents": contents, "system": system, "schema": response_schema})
        if self.fail:
            raise gemini_client.GeminiError("Gemini is busy right now. Try again in a minute.")
        if response_schema:
            return gemini_client.Reply(
                json.dumps({"answer": "This is a lab report.", "file_notes": "Hemoglobin 9.1 g/dL"}), "primary"
            )
        return gemini_client.Reply("A short title" if "title" in (system or "") else "An answer.", "primary")


@pytest.fixture
def fake(monkeypatch):
    gemini = FakeGemini()
    monkeypatch.setattr(gemini_client, "generate", gemini)
    return gemini


@pytest.fixture
def api():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    connection.Base.metadata.create_all(bind=engine, tables=[m.__table__ for m in (User, Chat, Message)])
    Session = sessionmaker(bind=engine)
    with Session() as db:
        db.add_all([User(id=i, email=f"u{i}@example.com", full_name="U", hashed_password="x") for i in (1, 2)])
        db.add_all([Chat(id=1, user_id=1, title="New Chat"), Chat(id=2, user_id=2, title="Other")])
        db.commit()

    def get_test_db():
        with Session() as session:
            yield session

    app = FastAPI()
    app.include_router(aiassistant.router)
    app.dependency_overrides[connection.get_db] = get_test_db
    app.dependency_overrides[get_current_user] = lambda: User(id=1, email="u1@example.com")
    client = TestClient(app)
    client.Session = Session
    return client


def _png():
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), "white").save(buffer, format="PNG")
    return buffer.getvalue()


def _attach(api, prompt="What is this?", name="report.png", data=None, mime="image/png", chat=1):
    return api.post(
        f"/aiassistant/chats/{chat}/files",
        files={"file": (name, data if data is not None else _png(), mime)},
        data={"prompt": prompt},
    )


def _say(api, text, chat=1):
    return api.post(f"/aiassistant/chats/{chat}/messages", json={"content": text, "message_type": "text"})


def _texts(call):
    return [p["text"] for c in call["contents"] for p in c["parts"] if "text" in p]


@pytest.mark.parametrize("name,mime", [("report.png", "image/png"), ("report.pdf", "application/pdf")])
def test_attached_file_goes_to_gemini_with_the_question(api, fake, name, mime):
    data = _png() if mime == "image/png" else b"%PDF-1.4 test"

    response = _attach(api, name=name, data=data, mime=mime)

    assert response.status_code == 200, response.text
    parts = fake.calls[0]["contents"][-1]["parts"]
    inline = next(p["inline_data"] for p in parts if "inline_data" in p)
    assert (inline["mime_type"], base64.b64decode(inline["data"])) == (mime, data)
    assert any("What is this?" in t for t in _texts(fake.calls[0]))
    body = response.json()
    assert body["assistant_message"]["content"] == "This is a lab report."
    assert body["user_message"]["file_metadata"]["filename"] == name


def test_attachment_and_answer_are_still_there_after_reload(api, fake):
    _attach(api)

    messages = api.get("/aiassistant/chats/1/").json()["messages"]

    assert [(m["role"], m["content"]) for m in messages] == [
        ("user", "What is this?"),
        ("assistant", "This is a lab report."),
    ]
    assert messages[0]["file_metadata"]["filename"] == "report.png"


def test_a_file_can_be_attached_without_typing_anything(api, fake):
    body = _attach(api, prompt="").json()
    assert body["user_message"]["content"] == "Please explain this file."


def test_follow_up_questions_know_what_was_in_the_file(api, fake):
    _attach(api)
    fake.calls.clear()

    _say(api, "Is the hemoglobin low?")

    call = fake.calls[0]
    texts = _texts(call)
    assert any("Hemoglobin 9.1 g/dL" in t for t in texts)
    assert sum("Is the hemoglobin low?" == t for t in texts) == 1
    roles = [c["role"] for c in call["contents"]]
    assert all(a != b for a, b in zip(roles, roles[1:])) and roles[-1] == "user"


def test_a_failure_is_shown_as_a_failure_and_not_fed_back(api, fake):
    fake.fail = True
    body = _say(api, "Hello").json()
    assert body["assistant_message"]["processing_status"] == "error"
    assert "busy" in body["assistant_message"]["content"]

    fake.fail = False
    fake.calls.clear()
    _say(api, "Hello again")
    assert not any("busy" in t for t in _texts(fake.calls[0]))


@pytest.mark.parametrize("name,data,mime", [("a.txt", b"x", "text/plain"), ("big.png", b"0" * (10 * 1024 * 1024 + 1), "image/png")], ids=["wrong type", "too large"])
def test_unsupported_or_oversized_files_are_refused_and_not_saved(api, fake, name, data, mime):
    response = _attach(api, name=name, data=data, mime=mime)
    assert response.status_code == 400, response.text
    assert fake.calls == []
    assert api.get("/aiassistant/chats/1/").json()["messages"] == []


def test_cannot_attach_to_someone_elses_chat(api, fake):
    assert _attach(api, chat=2).status_code == 404
    assert fake.calls == []


def test_first_message_names_the_chat(api, fake):
    assert _attach(api).json()["chat_title"] == "A short title"


def test_long_chats_keep_their_old_messages(api, fake):
    with api.Session() as db:
        db.add_all([Message(chat_id=1, content=f"m{i}", role="user") for i in range(120)])
        db.commit()

    assert _say(api, "one more").status_code == 200

    with api.Session() as db:
        assert db.query(Message).filter(Message.chat_id == 1).count() == 122


# ---------- one empty chat at a time ----------


def _new_chat(api):
    response = api.post("/aiassistant/chats", json={"title": "New Chat"})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_asking_for_a_new_chat_again_reuses_the_empty_one(api):
    # the fixture already gave this user an empty chat, id 1
    assert [_new_chat(api), _new_chat(api)] == [1, 1]
    assert len(api.get("/aiassistant/chats").json()) == 1


def test_a_new_chat_is_created_once_the_last_one_has_a_message(api, fake):
    _say(api, "Hello")

    first = _new_chat(api)

    assert first != 1 and _new_chat(api) == first
    assert len(api.get("/aiassistant/chats").json()) == 2


def test_an_archived_or_another_users_empty_chat_is_not_reused(api):
    with api.Session() as db:
        db.get(Chat, 1).is_archived = True
        db.commit()
    assert _new_chat(api) not in (1, 2)
