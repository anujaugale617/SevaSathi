"""Repository factory supporting offline in-memory mode and Render PostgreSQL."""

from __future__ import annotations

from app.core.config import Settings
from app.modules.scheme_catalog.loader import SchemeCatalogLoader
from app.repositories.assisted_adapter import (
    InMemoryAssistedSessionRepository,
    PostgresAssistedSessionRepository,
)
from app.repositories.base import CitizenProfileRepository, DatabaseNotConfiguredError
from app.repositories.memory_adapter import InMemoryCitizenProfileRepository
from app.repositories.postgres_adapter import (
    PostgresCitizenProfileRepository,
    PostgresEligibilityAuditRepository,
    PostgresSchemeCatalogRepository,
)

_MEMORY_SINGLETON: InMemoryCitizenProfileRepository | None = None
_ASSISTED_MEMORY_SINGLETON: InMemoryAssistedSessionRepository | None = None


def get_profile_repository(settings: Settings) -> CitizenProfileRepository:
    """Resolve the active profile repository."""
    global _MEMORY_SINGLETON

    backend = settings.database_backend
    if backend in {"unconfigured", "memory", ""}:
        if _MEMORY_SINGLETON is None:
            _MEMORY_SINGLETON = InMemoryCitizenProfileRepository()
        return _MEMORY_SINGLETON

    if backend == "postgresql":
        if not settings.database_url.strip():
            raise DatabaseNotConfiguredError(
                "DATABASE_BACKEND is 'postgresql' but DATABASE_URL is empty. "
                "Provide a valid connection URL in back-end/.env."
            )
        return PostgresCitizenProfileRepository(settings.database_url)

    if backend == "sqlite":
        raise DatabaseNotConfiguredError(
            "Database backend 'sqlite' is reserved for future integration. "
            "Provide connection details and approval before enabling a persistent driver."
        )

    raise DatabaseNotConfiguredError(
        f"Unsupported DATABASE_BACKEND '{backend}'. Expected 'unconfigured', 'sqlite', or 'postgresql'."
    )


def get_scheme_catalog_repository(
    settings: Settings,
) -> SchemeCatalogLoader | PostgresSchemeCatalogRepository:
    """Return PostgreSQL scheme catalog when configured, otherwise JSON loader."""
    if settings.is_database_configured:
        return PostgresSchemeCatalogRepository(settings.database_url)
    return SchemeCatalogLoader()


def get_eligibility_audit_repository(
    settings: Settings,
) -> PostgresEligibilityAuditRepository | None:
    """Return PostgreSQL audit store when configured, otherwise None (in-memory mode)."""
    if settings.is_database_configured:
        return PostgresEligibilityAuditRepository(settings.database_url)
    return None


def get_assisted_session_repository(
    settings: Settings,
) -> InMemoryAssistedSessionRepository | PostgresAssistedSessionRepository:
    """Return PostgreSQL assisted-session store when configured, otherwise in-memory."""
    global _ASSISTED_MEMORY_SINGLETON
    if settings.is_database_configured:
        return PostgresAssistedSessionRepository(settings.database_url)
    if _ASSISTED_MEMORY_SINGLETON is None:
        _ASSISTED_MEMORY_SINGLETON = InMemoryAssistedSessionRepository()
    return _ASSISTED_MEMORY_SINGLETON


def get_database_status_label(settings: Settings) -> str:
    if settings.database_backend == "postgresql":
        if settings.database_url.strip():
            return "connected_postgresql"
        return "pending_approval_postgresql"
    if settings.database_backend == "sqlite":
        return "pending_approval_sqlite"
    return "unconfigured_awaiting_approval"
