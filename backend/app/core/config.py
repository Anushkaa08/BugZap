"""Application configuration loaded from environment variables (.env supported)."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]  # backend/


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "BugZap API"
    ENVIRONMENT: str = "development"  # development | test | production
    DEBUG: bool = False

    # Database. SQLite for local dev/tests, PostgreSQL for production.
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'bugzap.db').as_posix()}"

    # Security
    SECRET_KEY: str = "change-me-in-development-only-not-for-production-use"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    BCRYPT_ROUNDS: int = 12  # lowered only in the automated test-suite for speed

    # CORS (comma separated in env)
    # NoDecode: accept plain comma-separated values in .env instead of JSON.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    # Uploads
    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    MAX_UPLOAD_SIZE_MB: int = 5
    ALLOWED_UPLOAD_EXTENSIONS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: [
            ".png",
            ".jpg",
            ".jpeg",
            ".gif",
            ".webp",
            ".pdf",
            ".txt",
            ".log",
            ".csv",
            ".json",
            ".zip",
        ]
    )

    # Rate limiting for sensitive endpoints (login/register/refresh)
    RATE_LIMIT_ENABLED: bool = True
    AUTH_RATE_LIMIT_PER_MINUTE: int = 10

    # Notifications: how many days before due date a reminder is created
    DUE_SOON_DAYS: int = 2

    @field_validator("CORS_ORIGINS", "ALLOWED_UPLOAD_EXTENSIONS", mode="before")
    @classmethod
    def split_csv(cls, value):
        """Accept "a,b,c" or a JSON list '["a", "b"]'."""
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [item.strip() for item in text.split(",") if item.strip()]
        return value

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production and settings.SECRET_KEY.startswith("change-me"):
        raise RuntimeError("SECRET_KEY must be set to a strong random value in production.")
    return settings


settings = get_settings()
