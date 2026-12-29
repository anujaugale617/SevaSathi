"""Phase 4 CSC / Family Assisted Mode API routes (consent + token-scoped access)."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Query, status

from app.core.config import get_settings
from app.modules.readiness.engine import build_readiness_report
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import (
    get_assisted_session_repository,
    get_profile_repository,
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.phase4 import (
    AssistedReadinessSummary,
    AssistedSessionCreateRequest,
    AssistedSessionCreatedResponse,
    AssistedSessionPublic,
)
from app.services.localization import resolve_locale

router = APIRouter(prefix="/assisted", tags=["assisted mode"])


@router.post(
    "/sessions",
    response_model=ApiResponse[AssistedSessionCreatedResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_assisted_session(
    request: AssistedSessionCreateRequest,
) -> ApiResponse[AssistedSessionCreatedResponse]:
    if not request.consent_granted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit citizen consent (consent_granted=true) is required.",
        )

    settings = get_settings()
    try:
        profile_repo = get_profile_repository(settings)
        existing = profile_repo.get(request.profile_id)
    except (DatabaseNotConfiguredError, DatabaseConnectionError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Profile '{request.profile_id}' not found.",
        )

    try:
        session_repo = get_assisted_session_repository(settings)
        session, token = session_repo.create(request)
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return ApiResponse(
        message="Assisted session created with time-boxed citizen consent.",
        data=AssistedSessionCreatedResponse(session=session, access_token=token),
    )


@router.get("/sessions/{session_id}", response_model=ApiResponse[AssistedSessionPublic])
def get_assisted_session(session_id: str) -> ApiResponse[AssistedSessionPublic]:
    settings = get_settings()
    try:
        session = get_assisted_session_repository(settings).get(session_id)
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assisted session not found.",
        )
    return ApiResponse(message="Assisted session status retrieved.", data=session)


@router.post("/sessions/{session_id}/revoke", response_model=ApiResponse[AssistedSessionPublic])
def revoke_assisted_session(session_id: str) -> ApiResponse[AssistedSessionPublic]:
    settings = get_settings()
    try:
        revoked = get_assisted_session_repository(settings).revoke(session_id)
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    if not revoked:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assisted session not found.",
        )
    return ApiResponse(
        message="Citizen consent revoked. Access token is immediately invalidated.",
        data=revoked,
    )


@router.get(
    "/sessions/{session_id}/readiness",
    response_model=ApiResponse[AssistedReadinessSummary],
)
def get_assisted_readiness(
    session_id: str,
    scheme_id: str = Query(..., min_length=2, max_length=64),
    x_assisted_token: str | None = Header(default=None, alias="X-Assisted-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[AssistedReadinessSummary]:
    if not x_assisted_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing X-Assisted-Token header.",
        )

    settings = get_settings()
    locale = resolve_locale(accept_language)

    try:
        session_repo = get_assisted_session_repository(settings)
        session, err = session_repo.verify_access(
            session_id=session_id,
            raw_token=x_assisted_token,
            required_scope="view_readiness",
        )
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if err or not session:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=err or "Access denied.",
        )

    try:
        rec = get_profile_repository(settings).get(session.profile_id)
        loader = get_scheme_catalog_repository(settings)
        scheme = loader.get_scheme(scheme_id)
        meta = loader.get_catalog_meta()
    except (DatabaseNotConfiguredError, DatabaseConnectionError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    if not scheme:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scheme not found.")

    readiness = build_readiness_report(
        profile=rec.profile,
        scheme=scheme,
        verification_disclaimer=str(meta.get("verification_disclaimer", "")),
        locale=locale,
    )
    can_read_profile = "read_profile" in session.consent_scopes
    if not can_read_profile:
        # Enforce least-privilege scope minimization when read_profile is not granted.
        for item in readiness.document_intelligence.provenance_summary:
            item.value_preview = "[restricted — read_profile scope not granted]"

    return ApiResponse(
        message="Read-only assisted readiness retrieved.",
        data=AssistedReadinessSummary(
            session_id=session.session_id,
            helper_mode=session.helper_mode,
            consent_scopes=session.consent_scopes,
            profile_alias=rec.profile.display_name if can_read_profile else None,
            citizen_categories=rec.profile.citizen_categories if can_read_profile else [],
            readiness=readiness,
        ),
    )
