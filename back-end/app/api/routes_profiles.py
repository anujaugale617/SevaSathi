"""Citizen profile API routes. Every saved-profile route requires its owner token."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, status
from fastapi.exceptions import RequestValidationError

from app.core.config import get_settings
from app.core.ownership import (
    hash_token,
    load_owned_profile,
    new_owner_token,
    profile_repository,
    require_owner,
)
from app.schemas.common import ApiResponse
from app.schemas.profile import (
    ProfileCreatedRecord,
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)
from app.services.localization import get_message, resolve_locale
from app.services.profile_service import evaluate_profile_readiness

router = APIRouter(prefix="/profiles", tags=["profiles"])


def _require_consent(payload: UniversalCitizenProfileInput) -> None:
    if not payload.consent_acknowledged:
        raise RequestValidationError(
            [{"loc": ("body", "consent_acknowledged"), "type": "consent_required", "msg": "Consent is required."}]
        )
    if not payload.details.sensitive_consent:
        # Withdrawal deletes optional sensitive answers, including older records.
        payload.citizen_categories = [c for c in payload.citizen_categories if c != "persons_with_disabilities"]
        payload.family.has_person_with_disability_in_family = False
        payload.documents = [d for d in payload.documents if d.document_id not in {"caste_certificate", "disability_certificate"}]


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
    response_model=ApiResponse[ProfileCreatedRecord],
    status_code=status.HTTP_201_CREATED,
)
def create_profile(
    payload: UniversalCitizenProfileInput,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[ProfileCreatedRecord]:
    locale = resolve_locale(accept_language or payload.preferred_language)
    _require_consent(payload)
    token = new_owner_token()
    record = profile_repository(get_settings()).create(
        payload, evaluate_profile_readiness(payload), hash_token(token)
    )
    return ApiResponse(
        message=get_message("profile_created", locale),
        data=ProfileCreatedRecord(**dict(record), owner_token=token),
    )


@router.get("/{profile_id}", response_model=ApiResponse[UniversalCitizenProfileRecord])
def get_profile(
    profile_id: str,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
) -> ApiResponse[UniversalCitizenProfileRecord]:
    record = load_owned_profile(get_settings(), profile_id, x_profile_token)
    return ApiResponse(message="Profile retrieved.", data=record)


@router.put("/{profile_id}", response_model=ApiResponse[UniversalCitizenProfileRecord])
def update_profile(
    profile_id: str,
    payload: UniversalCitizenProfileInput,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[UniversalCitizenProfileRecord]:
    locale = resolve_locale(accept_language or payload.preferred_language)
    settings = get_settings()
    require_owner(settings, profile_id, x_profile_token)
    _require_consent(payload)
    updated = profile_repository(settings).update(
        profile_id, payload, evaluate_profile_readiness(payload)
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=get_message("profile_not_found", locale),
        )
    return ApiResponse(message=get_message("profile_updated", locale), data=updated)


@router.delete("/{profile_id}", response_model=ApiResponse[dict[str, str]])
def delete_profile(
    profile_id: str,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[dict[str, str]]:
    locale = resolve_locale(accept_language)
    settings = get_settings()
    require_owner(settings, profile_id, x_profile_token)
    deleted = profile_repository(settings).delete(profile_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=get_message("profile_not_found", locale),
        )
    return ApiResponse(
        message=get_message("profile_deleted", locale),
        data={"profile_id": profile_id, "status": "deleted"},
    )


@router.get("/{profile_id}/export", response_model=ApiResponse[UniversalCitizenProfileRecord])
def export_profile(profile_id: str, x_profile_token: str | None = Header(default=None, alias="X-Profile-Token")):
    return ApiResponse(message="Personal profile export.", data=load_owned_profile(get_settings(), profile_id, x_profile_token))


@router.get("/{profile_id}/stark-context")
def stark_context(profile_id: str, x_profile_token: str | None = Header(default=None, alias="X-Profile-Token")):
    from app.services.profile_service import profile_ai_facts
    profile = load_owned_profile(get_settings(), profile_id, x_profile_token).profile
    if not profile.details.stark_consent:
        raise HTTPException(status_code=403, detail="STARK profile consent required.")
    return ApiResponse(message="Permitted eligibility facts only.", data=profile_ai_facts(profile))
