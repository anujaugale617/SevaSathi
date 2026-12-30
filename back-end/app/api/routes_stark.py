"""STARK AI — Your Personal Application Architect API routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Header, Request, status

from app.core.config import get_settings
from app.core.limits import CHAT_AI_BUCKET, rate_limited
from app.core.ownership import resolve_request_profile, load_owned_profile
from app.modules.stark_ai.architect import build_application_blueprint
from app.modules.stark_ai.chat import answer_chat
from app.modules.stark_ai.interview import answer_interview
from app.modules.stark_ai.client import StarkAIClient
from app.repositories.factory import (
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.chat import ChatRequest, ChatResponse
from app.schemas.common import ApiResponse
from app.schemas.phase3 import (
    StarkAIEnvelope,
    StarkBlueprintRequest,
    StarkGenerateRequest,
)
from app.schemas.stark import StarkBlueprintResponse
from app.services.localization import resolve_locale

router = APIRouter(prefix="/stark", tags=["STARK AI"])


def _resolve_profile_and_scheme(settings, profile_id, inline_profile, scheme_id, x_profile_token, facts=None):
    profile = resolve_request_profile(settings, profile_id, inline_profile, x_profile_token, facts)

    if profile_id and not profile.details.stark_consent:
        raise HTTPException(status_code=403, detail="Enable STARK profile consent in your profile first.")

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
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[StarkBlueprintResponse]:
    settings = get_settings()
    locale = resolve_locale(accept_language or request.preferred_language)
    profile, scheme, disclaimer = _resolve_profile_and_scheme(
        settings, request.profile_id, request.profile, request.scheme_id, x_profile_token, request.facts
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
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[StarkAIEnvelope]:
    """Invoke live Gemini LLM for one of the 5 capabilities.

    Honesty guarantee: returns HTTP 503 with status='blocked_no_api_key' when
    GEMINI_API_KEY is missing. Never fabricates AI output.
    """
    settings = get_settings()
    locale = resolve_locale(accept_language or request.target_language)
    profile, scheme, disclaimer = _resolve_profile_and_scheme(
        settings, request.profile_id, request.profile, request.scheme_id, x_profile_token, request.facts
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


@router.post("/chat", response_model=ApiResponse[ChatResponse])
def chat(
    request: ChatRequest,
    http: Request,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[ChatResponse]:
    """Answer scheme questions, or run the interview when `interview` is sent.

    Needs no profile, stores nothing, and never decides eligibility.
    """
    if request.interview is None or request.interview.action == "message":
        client = http.client.host if http.client else "unknown"
        wait = http.state.limiter.retry_after(client, *CHAT_AI_BUCKET)
        if wait:
            return rate_limited(wait)  # type: ignore[return-value]
    settings = get_settings()
    locale = resolve_locale(accept_language or request.preferred_language)
    if request.profile_id:
        profile = load_owned_profile(settings, request.profile_id, x_profile_token).profile
        if request.interview is None or not profile.details.stark_consent:
            raise HTTPException(status_code=403, detail="Profile use requires an interview and current STARK consent.")
    schemes = get_scheme_catalog_repository(settings).list_schemes()
    reply = answer_interview if request.interview else answer_chat
    return ApiResponse(message="Answer ready.", data=reply(settings, request, schemes, locale))
