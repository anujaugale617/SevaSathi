"""Universal Citizen Profile API routes (Phase 1 ephemeral adapter)."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Query, status

from app.core.config import get_settings
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import get_profile_repository
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.profile import (
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)
from app.services.localization import get_message, resolve_locale
from app.services.profile_service import evaluate_profile_readiness

router = APIRouter(prefix="/profiles", tags=["profiles"])


def _get_repo():
    try:
        return get_profile_repository(get_settings())
    except (DatabaseNotConfiguredError, DatabaseConnectionError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def _run_repo_call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post("/validate", response_model=ApiResponse[ProfileReadinessSummary])
def validate_profile(
    payload: UniversalCitizenProfileInput,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[ProfileReadinessSummary]:
    locale = resolve_locale(accept_language or payload.preferred_language)
    readiness = evaluate_profile_readiness(payload)
    return ApiResponse(
        message=get_message("profile_valid", locale),
        data=readiness,
    )


@router.post(
    "",
    response_model=ApiResponse[UniversalCitizenProfileRecord],
    status_code=status.HTTP_201_CREATED,
)
def create_profile(
    payload: UniversalCitizenProfileInput,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[UniversalCitizenProfileRecord]:
    locale = resolve_locale(accept_language or payload.preferred_language)
    repo = _get_repo()
    readiness = evaluate_profile_readiness(payload)
    record = _run_repo_call(repo.create, payload, readiness)
    return ApiResponse(
        message=get_message("profile_created", locale),
        data=record,
    )


@router.get("", response_model=ApiResponse[list[UniversalCitizenProfileRecord]])
def list_profiles(
    limit: int = Query(default=25, ge=1, le=100),
) -> ApiResponse[list[UniversalCitizenProfileRecord]]:
    repo = _get_repo()
    return ApiResponse(
        message="Profiles retrieved.",
        data=_run_repo_call(repo.list_all, limit=limit),
    )


@router.get("/{profile_id}", response_model=ApiResponse[UniversalCitizenProfileRecord])
def get_profile(
    profile_id: str,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[UniversalCitizenProfileRecord]:
    locale = resolve_locale(accept_language)
    repo = _get_repo()
    record = _run_repo_call(repo.get, profile_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=get_message("profile_not_found", locale),
        )
    return ApiResponse(message="Profile retrieved.", data=record)


@router.put("/{profile_id}", response_model=ApiResponse[UniversalCitizenProfileRecord])
def update_profile(
    profile_id: str,
    payload: UniversalCitizenProfileInput,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[UniversalCitizenProfileRecord]:
    locale = resolve_locale(accept_language or payload.preferred_language)
    repo = _get_repo()
    readiness = evaluate_profile_readiness(payload)
    updated = _run_repo_call(repo.update, profile_id, payload, readiness)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=get_message("profile_not_found", locale),
        )
    return ApiResponse(message=get_message("profile_updated", locale), data=updated)


@router.delete("/{profile_id}", response_model=ApiResponse[dict[str, str]])
def delete_profile(
    profile_id: str,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[dict[str, str]]:
    locale = resolve_locale(accept_language)
    repo = _get_repo()
    deleted = _run_repo_call(repo.delete, profile_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=get_message("profile_not_found", locale),
        )
    return ApiResponse(
        message=get_message("profile_deleted", locale),
        data={"profile_id": profile_id, "status": "deleted"},
    )
