"""
A small client for the Gemini API (generateContent over HTTPS).

Models are tried in order (settings.gemini_model, then settings.gemini_fallback_models)
because a model is sometimes overloaded or withdrawn. The key travels in a header and is
never logged.
"""

import base64
from typing import List, NamedTuple, Optional

import httpx

from app.core.config import settings
from app.core.logging import app_logger

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"
TRY_NEXT_MODEL = {404, 408, 429, 500, 502, 503, 504}
TIMEOUT_SECONDS = 45


class Reply(NamedTuple):
    text: str
    model: str


class GeminiError(Exception):
    """user_message is safe to show in the chat; the exception text is for the log."""

    def __init__(self, user_message: str, detail: str = ""):
        super().__init__(detail or user_message)
        self.user_message = user_message


def text_part(text: str) -> dict:
    return {"text": text}


def file_part(mime_type: str, data: bytes) -> dict:
    return {"inline_data": {"mime_type": mime_type, "data": base64.b64encode(data).decode()}}


async def generate(
    contents: List[dict],
    *,
    system: Optional[str] = None,
    response_schema: Optional[dict] = None,
    transport: Optional[httpx.AsyncBaseTransport] = None,
) -> Reply:
    """Send a conversation to Gemini and return the answer text and the model that gave it."""
    key = (settings.gemini_api_key or "").strip()
    if not key:
        raise GeminiError("The assistant isn't set up yet: no Gemini API key is configured.")

    config = {"temperature": settings.ai_temperature, "maxOutputTokens": settings.max_tokens}
    if response_schema:
        config.update(responseMimeType="application/json", responseSchema=response_schema)
    payload = {"contents": contents, "generationConfig": config}
    if system:
        payload["systemInstruction"] = {"parts": [text_part(system)]}

    problem = "no model is configured"
    rate_limited = False
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS, transport=transport) as client:
        for model in [settings.gemini_model, *settings.gemini_fallback_models]:
            try:
                response = await client.post(
                    f"{BASE_URL}/models/{model}:generateContent",
                    headers={"x-goog-api-key": key},
                    json=payload,
                )
            except httpx.HTTPError as e:
                problem = f"{model}: {type(e).__name__}"
                app_logger.warning(f"Gemini request failed ({problem}); trying the next model")
                continue

            if response.status_code == 200:
                return Reply(_answer_text(response.json()), model)

            message = _error_message(response).replace(key, "<key>")
            problem = f"{model}: HTTP {response.status_code}: {message}"
            if response.status_code in TRY_NEXT_MODEL:
                rate_limited = response.status_code == 429
                app_logger.warning(f"Gemini unavailable ({problem}); trying the next model")
                continue
            if response.status_code in (401, 403) or "api key" in message.lower():
                raise GeminiError("Gemini rejected the API key. An administrator needs to check it.", problem)
            raise GeminiError(
                "Gemini couldn't process this request. If you attached a file, check that it opens correctly.",
                problem,
            )

    if rate_limited:
        raise GeminiError("The Gemini usage limit was reached. Try again later.", problem)
    raise GeminiError("Gemini is busy right now. Try again in a minute.", problem)


def _answer_text(body: dict) -> str:
    candidate = (body.get("candidates") or [{}])[0]
    parts = (candidate.get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
    if not text:
        reason = candidate.get("finishReason") or body.get("promptFeedback", {}).get("blockReason")
        raise GeminiError(
            "Gemini didn't return an answer. Try rephrasing the question.", f"empty answer ({reason})"
        )
    return text


def _error_message(response: httpx.Response) -> str:
    try:
        return str(response.json()["error"]["message"])[:300]
    except (ValueError, KeyError, TypeError):
        return response.text[:300]
