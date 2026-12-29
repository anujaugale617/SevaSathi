"""CSC / Family Assisted Mode repositories (in-memory & PostgreSQL `public` schema).

Security guarantees:
- Requires explicit consent_granted=True before creation.
- Stores ONLY SHA-256 hash of the session access token (never plaintext).
- Compares token hashes using constant-time hmac.compare_digest.
- Supports immediate consent revocation and automatic expiry checks.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Any
from uuid import uuid4

from app.repositories.postgres_db import get_connection
from app.schemas.phase4 import (
    AssistedSessionCreateRequest,
    AssistedSessionPublic,
    ConsentScope,
    HelperMode,
)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _is_active(expires_at: datetime, revoked_at: datetime | None) -> bool:
    return revoked_at is None and expires_at > datetime.now(timezone.utc)


def _verify_hash(provided_token: str, stored_hash: str) -> bool:
    return hmac.compare_digest(_hash_token(provided_token), stored_hash)


class InMemoryAssistedSessionRepository:
    storage_mode: str = "in_memory_phase1"

    def __init__(self) -> None:
        self._store: dict[str, dict[str, Any]] = {}
        self._lock = Lock()

    def create(
        self, req: AssistedSessionCreateRequest
    ) -> tuple[AssistedSessionPublic, str]:
        if not req.consent_granted:
            raise ValueError("Explicit citizen consent is required to start an assisted session.")
        session_id = f"as_{uuid4().hex[:12]}"
        raw_token = secrets.token_urlsafe(24)
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(hours=req.expires_in_hours)

        row = {
            "session_id": session_id,
            "profile_id": req.profile_id,
            "helper_mode": req.helper_mode,
            "helper_label": req.helper_label,
            "consent_granted": True,
            "consent_scopes": list(req.consent_scopes),
            "consent_granted_at": now,
            "expires_at": expires_at,
            "revoked_at": None,
            "access_token_hash": _hash_token(raw_token),
        }
        with self._lock:
            self._store[session_id] = row
        return self._to_public(row), raw_token

    def get(self, session_id: str) -> AssistedSessionPublic | None:
        with self._lock:
            row = self._store.get(session_id)
            return self._to_public(row) if row else None

    def verify_access(
        self, session_id: str, raw_token: str, required_scope: ConsentScope
    ) -> tuple[AssistedSessionPublic | None, str | None]:
        with self._lock:
            row = self._store.get(session_id)
        if not row:
            return None, "Session not found."
        if row["revoked_at"] is not None:
            return None, "Citizen consent for this session has been revoked."
        if row["expires_at"] <= datetime.now(timezone.utc):
            return None, "Assisted session has expired."
        if not _verify_hash(raw_token, row["access_token_hash"]):
            return None, "Invalid assisted-access token."
        if required_scope not in row["consent_scopes"]:
            return None, f"Token does not grant required consent scope '{required_scope}'."
        return self._to_public(row), None

    def revoke(self, session_id: str) -> AssistedSessionPublic | None:
        with self._lock:
            row = self._store.get(session_id)
            if not row:
                return None
            if row["revoked_at"] is None:
                row["revoked_at"] = datetime.now(timezone.utc)
            return self._to_public(row)

    def delete(self, session_id: str) -> bool:
        with self._lock:
            return self._store.pop(session_id, None) is not None

    def _to_public(self, row: dict[str, Any]) -> AssistedSessionPublic:
        return AssistedSessionPublic(
            session_id=row["session_id"],
            profile_id=row["profile_id"],
            helper_mode=row["helper_mode"],  # type: ignore[arg-type]
            helper_label=row["helper_label"],
            consent_granted=bool(row["consent_granted"]),
            consent_scopes=list(row["consent_scopes"]),
            consent_granted_at=row["consent_granted_at"],
            expires_at=row["expires_at"],
            revoked_at=row["revoked_at"],
            is_active=_is_active(row["expires_at"], row["revoked_at"]),
            storage_mode=self.storage_mode,
        )


class PostgresAssistedSessionRepository:
    storage_mode: str = "postgresql"

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def create(
        self, req: AssistedSessionCreateRequest
    ) -> tuple[AssistedSessionPublic, str]:
        if not req.consent_granted:
            raise ValueError("Explicit citizen consent is required to start an assisted session.")
        session_id = f"as_{uuid4().hex[:12]}"
        raw_token = secrets.token_urlsafe(24)
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(hours=req.expires_in_hours)

        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.assisted_sessions (
                        session_id, profile_id, helper_mode, helper_label,
                        consent_granted, consent_scopes, consent_granted_at,
                        expires_at, revoked_at, access_token_hash
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NULL, %s)
                    """,
                    (
                        session_id,
                        req.profile_id,
                        req.helper_mode,
                        req.helper_label,
                        True,
                        list(req.consent_scopes),
                        now,
                        expires_at,
                        _hash_token(raw_token),
                    ),
                )
            conn.commit()

        public = AssistedSessionPublic(
            session_id=session_id,
            profile_id=req.profile_id,
            helper_mode=req.helper_mode,
            helper_label=req.helper_label,
            consent_granted=True,
            consent_scopes=list(req.consent_scopes),
            consent_granted_at=now,
            expires_at=expires_at,
            revoked_at=None,
            is_active=True,
            storage_mode=self.storage_mode,
        )
        return public, raw_token

    def get(self, session_id: str) -> AssistedSessionPublic | None:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT session_id, profile_id, helper_mode, helper_label,
                           consent_granted, consent_scopes, consent_granted_at,
                           expires_at, revoked_at
                    FROM public.assisted_sessions
                    WHERE session_id = %s
                    """,
                    (session_id,),
                )
                row = cur.fetchone()
                return self._to_public(row) if row else None

    def verify_access(
        self, session_id: str, raw_token: str, required_scope: ConsentScope
    ) -> tuple[AssistedSessionPublic | None, str | None]:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT session_id, profile_id, helper_mode, helper_label,
                           consent_granted, consent_scopes, consent_granted_at,
                           expires_at, revoked_at, access_token_hash
                    FROM public.assisted_sessions
                    WHERE session_id = %s
                    """,
                    (session_id,),
                )
                row = cur.fetchone()
        if not row:
            return None, "Session not found."
        if row["revoked_at"] is not None:
            return None, "Citizen consent for this session has been revoked."
        if row["expires_at"] <= datetime.now(timezone.utc):
            return None, "Assisted session has expired."
        if not _verify_hash(raw_token, str(row["access_token_hash"])):
            return None, "Invalid assisted-access token."
        if required_scope not in list(row["consent_scopes"] or []):
            return None, f"Token does not grant required consent scope '{required_scope}'."
        return self._to_public(row), None

    def revoke(self, session_id: str) -> AssistedSessionPublic | None:
        now = datetime.now(timezone.utc)
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE public.assisted_sessions
                    SET revoked_at = COALESCE(revoked_at, %s)
                    WHERE session_id = %s
                    RETURNING session_id, profile_id, helper_mode, helper_label,
                              consent_granted, consent_scopes, consent_granted_at,
                              expires_at, revoked_at
                    """,
                    (now, session_id),
                )
                row = cur.fetchone()
            conn.commit()
        return self._to_public(row) if row else None

    def delete(self, session_id: str) -> bool:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.assisted_sessions WHERE session_id = %s",
                    (session_id,),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted

    def _to_public(self, row: dict[str, Any]) -> AssistedSessionPublic:
        mode: HelperMode = row["helper_mode"]  # type: ignore[assignment]
        return AssistedSessionPublic(
            session_id=str(row["session_id"]),
            profile_id=str(row["profile_id"]),
            helper_mode=mode,
            helper_label=str(row["helper_label"]),
            consent_granted=bool(row["consent_granted"]),
            consent_scopes=list(row["consent_scopes"] or []),
            consent_granted_at=row["consent_granted_at"],
            expires_at=row["expires_at"],
            revoked_at=row["revoked_at"],
            is_active=_is_active(row["expires_at"], row["revoked_at"]),
            storage_mode=self.storage_mode,
        )
