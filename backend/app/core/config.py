from pydantic_settings import BaseSettings
from typing import Optional
import os
from pathlib import Path


class Settings(BaseSettings):
    # App settings
    app_name: str = "ProjectX"
    app_description: str = "A modern web application with FastAPI and React"
    app_version: str = "1.0.0"

    # Security settings
    secret_key: str = "your-secret-key-change-this-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    verification_token_expire_hours: int = 24

    # Database settings
    database_url: str = "sqlite:///./app.db"

    # Google OAuth settings
    google_client_id: Optional[str] = None
    google_client_secret: Optional[str] = None
    google_redirect_uri: str = "http://localhost:5173/auth/google/callback"

    # Frontend settings
    frontend_url: str = "http://localhost:5173"

    # Brevo Email API settings
    brevo_api_key: Optional[str] = None
    brevo_from_email: Optional[str] = None
    brevo_from_name: str = "DeepMed"

    # Superuser settings
    superuser_email: str = ""
    superuser_key: str = ""

    # AI Assistant settings (Google Gemini)
    gemini_api_key: Optional[str] = None
    # Tried in this order; a model can be overloaded or withdrawn.
    gemini_model: str = "gemini-3.5-flash"
    gemini_fallback_models: list = ["gemini-3.5-flash-lite", "gemini-flash-latest"]
    ai_temperature: float = 0.7
    max_file_size: int = 10 * 1024 * 1024  # 10MB
    allowed_file_types: list = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf",
    ]
    max_tokens: int = 8192  # includes the model's own reasoning

    # ML Models storage settings (Railway volume mounted at /app/backend/classifiers)
    # Root directory in Railway is /backend, so paths are relative to /app/backend
    ml_models_path: str = "classifiers"  # Will be /app/backend/classifiers in Railway

    # Uploaded images are stored in <ml_models_path>/uploads. Uploads are refused when the
    # volume has less free space than this, which keeps room for models.
    uploads_min_free_mb: int = 100

    class Config:
        env_file = ".env"
        extra = "ignore"  # a leftover or unrelated line in .env must not stop the server


settings = Settings()
