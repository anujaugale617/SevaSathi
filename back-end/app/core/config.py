"""Environment-driven application configuration.

Safely loads back-end/.env (override=False so explicit process environment
variables always take precedence) without logging or exposing credentials.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

# Resolve back-end/.env deterministically regardless of current working directory.
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
if _ENV_FILE.exists():
    load_dotenv(dotenv_path=_ENV_FILE, override=False)


def _parse_origins(raw: str) -> list[str]:
    origins = [item.strip() for item in raw.split(",") if item.strip()]
    return origins or ["http://localhost:3000", "http://127.0.0.1:3000"]


@dataclass(frozen=True)
class Settings:
    app_name: str = field(
        default_factory=lambda: os.environ.get("APP_NAME", "SEVA SATHI API")
    )
    app_env: str = field(
        default_factory=lambda: os.environ.get("APP_ENV", "development")
    )
    api_v1_prefix: str = field(
        default_factory=lambda: os.environ.get("API_V1_PREFIX", "/api/v1")
    )
    cors_allowed_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.environ.get(
                "CORS_ALLOWED_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000",
            )
        )
    )
    # Supported backends: unconfigured (in-memory), postgresql (requires DATABASE_URL), sqlite (future)
    database_backend: str = field(
        default_factory=lambda: os.environ.get("DATABASE_BACKEND", "unconfigured").strip().lower()
    )
    database_url: str = field(
        default_factory=lambda: os.environ.get("DATABASE_URL", "").strip()
    )
    # Optional STARK AI configuration (never expose key in API responses or logs)
    gemini_api_key: str = field(
        default_factory=lambda: os.environ.get("GEMINI_API_KEY", "")
    )
    gemini_model: str = field(
        default_factory=lambda: os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
    )
    max_profile_payload_bytes: int = 65_536

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def is_database_configured(self) -> bool:
        return self.database_backend == "postgresql" and bool(
            self.database_url.strip()
        )


def get_settings() -> Settings:
    """Return a fresh snapshot of settings from environment variables."""
    return Settings()
