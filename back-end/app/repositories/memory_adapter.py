"""Phase 1 non-persistent in-memory repository adapter.

This exists strictly for local Phase 1 validation and demos while waiting
for explicit database selection (SQLite or PostgreSQL), credentials, and approval.
"""

from __future__ import annotations

from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4

from app.schemas.profile import (
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)


class InMemoryCitizenProfileRepository:
    """Thread-safe ephemeral store — cleared whenever the server restarts."""

    storage_mode: str = "in_memory_phase1"

    def __init__(self) -> None:
        self._store: dict[str, UniversalCitizenProfileRecord] = {}
        self._lock = Lock()

    def create(
        self,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord:
        profile_id = f"ss_{uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)
        record = UniversalCitizenProfileRecord(
            profile_id=profile_id,
            created_at=now,
            updated_at=now,
            storage_mode="in_memory_phase1",
            profile=payload,
            readiness=readiness,
        )
        with self._lock:
            self._store[profile_id] = record
        return record

    def get(self, profile_id: str) -> UniversalCitizenProfileRecord | None:
        with self._lock:
            return self._store.get(profile_id)

    def list_all(self, limit: int = 50) -> list[UniversalCitizenProfileRecord]:
        with self._lock:
            items = list(self._store.values())
        items.sort(key=lambda r: r.updated_at, reverse=True)
        return items[: max(1, min(limit, 200))]

    def update(
        self,
        profile_id: str,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord | None:
        with self._lock:
            existing = self._store.get(profile_id)
            if not existing:
                return None
            updated = UniversalCitizenProfileRecord(
                profile_id=existing.profile_id,
                created_at=existing.created_at,
                updated_at=datetime.now(timezone.utc),
                storage_mode="in_memory_phase1",
                profile=payload,
                readiness=readiness,
            )
            self._store[profile_id] = updated
            return updated

    def delete(self, profile_id: str) -> bool:
        with self._lock:
            return self._store.pop(profile_id, None) is not None
