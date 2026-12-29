"""Abstract repository contracts for future SQLite/PostgreSQL integration."""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from app.schemas.profile import (
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)


class DatabaseNotConfiguredError(RuntimeError):
    """Raised when a persistent DB backend is requested before setup approval."""


@runtime_checkable
class CitizenProfileRepository(Protocol):
    """Persistence contract for Universal Citizen Profiles."""

    storage_mode: str

    def create(
        self,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord:
        ...

    def get(self, profile_id: str) -> UniversalCitizenProfileRecord | None:
        ...

    def list_all(self, limit: int = 50) -> list[UniversalCitizenProfileRecord]:
        ...

    def update(
        self,
        profile_id: str,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord | None:
        ...

    def delete(self, profile_id: str) -> bool:
        ...


@runtime_checkable
class SchemeCatalogRepository(Protocol):
    """Future contract for querying verified government scheme records."""

    def list_schemes(self, category_id: str | None = None) -> list[dict[str, object]]:
        ...
