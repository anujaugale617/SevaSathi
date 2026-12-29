"""Health and runtime status endpoint (never exposes secrets or DB URLs)."""

from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.repositories.factory import get_database_status_label
from app.repositories.postgres_db import DatabaseConnectionError, ping_database
from app.schemas.common import ApiResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=ApiResponse[dict[str, object]])
def health_check() -> ApiResponse[dict[str, object]]:
    settings = get_settings()
    db_status = get_database_status_label(settings)
    storage_mode = "postgresql" if settings.is_database_configured else "in_memory_phase1"
    db_connected = False

    if settings.is_database_configured:
        try:
            ping = ping_database(settings.database_url)
            db_connected = bool(ping.get("ok"))
        except DatabaseConnectionError:
            db_connected = False
            db_status = "postgresql_unreachable"

    return ApiResponse(
        message="SEVA SATHI API is healthy.",
        data={
            "service": settings.app_name,
            "phase": 1,
            "environment": settings.app_env,
            "database_status": db_status,
            "database_connected": db_connected,
            "storage_mode": storage_mode,
            "gemini_configured": settings.is_gemini_configured,
        },
    )
