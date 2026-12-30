"""Profile ownership: possession of a random token, not identity verification.

The raw token is returned once at creation. Only its SHA-256 hash is stored;
the token has 256 bits of entropy, so a slow password hash is unnecessary.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets

from fastapi import HTTPException, status

from app.core.config import Settings
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import get_profile_repository
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.facts import CitizenFacts
from app.schemas.profile import UniversalCitizenProfileInput, UniversalCitizenProfileRecord


def new_owner_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def profile_repository(settings: Settings):
    try:
        return get_profile_repository(settings)
    except DatabaseNotConfiguredError as exc:
        raise DatabaseConnectionError("Database configuration missing.") from exc


def _check(token: str | None, stored: str | None) -> None:
    """Unknown profiles, ownerless profiles and wrong tokens all fail identically,
    so callers cannot probe which profile IDs exist."""
    matches = hmac.compare_digest(hash_token(token or ""), stored or "0" * 64)
    if not token or not stored or not matches:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Profile access denied.")


def _require_token(token: str | None) -> None:
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Profile token required.")


def require_owner(settings: Settings, profile_id: str, token: str | None) -> None:
    _require_token(token)
    _check(token, profile_repository(settings).get_owner_token_hash(profile_id))


def load_owned_profile(
    settings: Settings, profile_id: str, token: str | None
) -> UniversalCitizenProfileRecord:
    _require_token(token)
    record, stored = profile_repository(settings).get_with_owner_hash(profile_id)
    _check(token, stored)
    return record


def resolve_request_profile(
    settings: Settings,
    profile_id: str | None,
    inline_profile: UniversalCitizenProfileInput | None,
    token: str | None,
    facts: CitizenFacts | None = None,
) -> UniversalCitizenProfileInput:
    """Use the caller's own inline profile or facts, or a saved profile they own."""
    if facts is not None:
        return facts.to_profile()
    if inline_profile is not None:
        return inline_profile
    if profile_id:
        return load_owned_profile(settings, profile_id, token).profile
    raise HTTPException(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail="Provide either profile_id or an inline profile object.",
    )
