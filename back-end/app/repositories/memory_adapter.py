"""Non-persistent in-memory repository, used only when no database is configured."""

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

    storage_mode: str = "in_memory"

    def __init__(self) -> None:
        self._store: dict[str, UniversalCitizenProfileRecord] = {}
        self._owner_hashes: dict[str, str] = {}
        self._lock = Lock()

    def create(
        self,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
        owner_token_hash: str,
    ) -> UniversalCitizenProfileRecord:
        profile_id = f"ss_{uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)
        record = UniversalCitizenProfileRecord(
            profile_id=profile_id,
            created_at=now,
            updated_at=now,
            storage_mode="in_memory",
            profile=payload,
            readiness=readiness,
        )
        with self._lock:
            self._store[profile_id] = record
            self._owner_hashes[profile_id] = owner_token_hash
        return record

    def get_with_owner_hash(
        self, profile_id: str
    ) -> tuple[UniversalCitizenProfileRecord | None, str | None]:
        with self._lock:
            return self._store.get(profile_id), self._owner_hashes.get(profile_id)

    def get_owner_token_hash(self, profile_id: str) -> str | None:
        with self._lock:
            return self._owner_hashes.get(profile_id)

    def get(self, profile_id: str) -> UniversalCitizenProfileRecord | None:
        with self._lock:
            return self._store.get(profile_id)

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
                storage_mode="in_memory",
                profile=payload,
                readiness=readiness,
            )
            self._store[profile_id] = updated
            return updated

    def delete(self, profile_id: str) -> bool:
        with self._lock:
            self._owner_hashes.pop(profile_id, None)
            return self._store.pop(profile_id, None) is not None
