"""Phase 3 STARK AI — Your Personal Application Architect API routes."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, status

from app.core.config import get_settings
from app.modules.stark_ai.architect import build_application_blueprint
from app.modules.stark_ai.client import StarkAIClient
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import (
    get_profile_repository,
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.phase3 import (
    StarkAIEnvelope,
    StarkBlueprintRequest,
    StarkBlueprintResponse,
    StarkGenerateRequest,
)
from app.services.localization import resolve_locale

router = APIRouter(prefix="/stark", tags=["STARK AI"])


def _resolve_profile_and_scheme(settings, profile_id, inline_profile, scheme_id):
    profile = inline_profile
    if profile is None and profile_id:
        try:
            repo = get_profile_repository(settings)
            record = repo.get(profile_id)
        except (DatabaseNotConfiguredError, DatabaseConnectionError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Profile '{profile_id}' not found.",
            )
        profile = record.profile

    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either profile_id or an inline profile object.",
        )

    try:
        loader = get_scheme_catalog_repository(settings)
        scheme = loader.get_scheme(scheme_id)
        meta = loader.get_catalog_meta()
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not scheme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Scheme '{scheme_id}' not found.",
        )

    return profile, scheme, str(meta.get("verification_disclaimer", ""))


@router.get("/status", response_model=ApiResponse[dict[str, object]])
def get_stark_status() -> ApiResponse[dict[str, object]]:
    settings = get_settings()
    info = StarkAIClient(settings).describe_status()
    return ApiResponse(
        message="STARK AI ready." if info["configured"] else "STARK AI Gemini LLM is blocked (GEMINI_API_KEY not configured).",
        data=info,
    )


@router.post("/blueprint", response_model=ApiResponse[StarkBlueprintResponse])
def create_blueprint(
    request: StarkBlueprintRequest,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[StarkBlueprintResponse]:
    settings = get_settings()
    locale = resolve_locale(accept_language or request.preferred_language)
    profile, scheme, disclaimer = _resolve_profile_and_scheme(
        settings, request.profile_id, request.profile, request.scheme_id
    )
    blueprint = build_application_blueprint(
        settings=settings,
        profile=profile,
        scheme=scheme,
        verification_disclaimer=disclaimer,
        supplemental_answers=request.supplemental_answers,
        document_evidence=request.document_evidence,
        locale=locale,
        include_ai_explanation=request.include_ai_explanation,
    )
    return ApiResponse(
        message="Application blueprint generated deterministically.",
        data=blueprint,
    )


@router.post("/generate", response_model=ApiResponse[StarkAIEnvelope])
def generate_with_gemini(
    request: StarkGenerateRequest,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[StarkAIEnvelope]:
    """Invoke live Gemini LLM for one of the 5 capabilities.

    Honesty guarantee: returns HTTP 503 with status='blocked_no_api_key' when
    GEMINI_API_KEY is missing. Never fabricates AI output.
    """
    settings = get_settings()
    locale = resolve_locale(accept_language or request.target_language)
    profile, scheme, disclaimer = _resolve_profile_and_scheme(
        settings, request.profile_id, request.profile, request.scheme_id
    )

    blueprint = build_application_blueprint(
        settings=settings,
        profile=profile,
        scheme=scheme,
        verification_disclaimer=disclaimer,
        supplemental_answers=request.supplemental_answers,
        document_evidence=request.document_evidence,
        locale=locale,
        include_ai_explanation=False,
    )

    context_by_capability = {
        "scheme_blueprint": blueprint.scheme_blueprint,
        "document_guide": blueprint.document_guide,
        "journey_map": {"journey_map": blueprint.journey_map, "scheme": blueprint.scheme_blueprint["title"]},
        "language_translator": {
            "target_language": locale,
            "scheme_blueprint": blueprint.scheme_blueprint,
            "readiness_report": blueprint.readiness_report,
        },
        "readiness_report": blueprint.readiness_report,
    }

    client = StarkAIClient(settings)
    result = client.generate(
        capability=request.capability,
        context=context_by_capability[request.capability],  # type: ignore[arg-type]
        locale=locale,
        user_question=request.user_question,
    )

    if result.status == "blocked_no_api_key":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": result.status,
                "blocked_reason": result.blocked_reason,
                "capability": result.capability,
                "language": result.language,
                "authority_notice": result.authority_notice,
            },
        )

    if result.status == "error_provider_unavailable":
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "status": result.status,
                "error_detail": result.error_detail,
                "capability": result.capability,
                "language": result.language,
            },
        )

    return ApiResponse(message="STARK AI response generated via Gemini.", data=result)
