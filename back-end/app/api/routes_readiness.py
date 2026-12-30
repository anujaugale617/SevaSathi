"""Application Readiness, Deadlines & Export API routes."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Query, status
from fastapi.responses import PlainTextResponse

from app.core.config import get_settings
from app.core.ownership import resolve_request_profile
from app.modules.readiness.engine import (
    build_readiness_report,
    compute_deadline_item,
    format_readiness_json,
    format_readiness_markdown,
)
from app.modules.stark_ai.blueprint import build_plan
from app.repositories.factory import (
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.phase4 import (
    ApplicationReadinessReport,
    DeadlineItem,
    ReadinessRequest,
)
from app.services.localization import resolve_locale

router = APIRouter(tags=["readiness & deadlines"])


def _resolve_readiness(request: ReadinessRequest, accept_language: str | None, x_profile_token: str | None) -> tuple[ApplicationReadinessReport, dict]:
    settings = get_settings()
    locale = resolve_locale(accept_language or request.preferred_language)

    profile = resolve_request_profile(settings, request.profile_id, request.profile, x_profile_token, request.facts)

    try:
        loader = get_scheme_catalog_repository(settings)
        scheme = loader.get_scheme(request.scheme_id)
        meta = loader.get_catalog_meta()
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not scheme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Scheme '{request.scheme_id}' not found.",
        )

    report = build_readiness_report(
        profile=profile,
        scheme=scheme,
        verification_disclaimer=str(meta.get("verification_disclaimer", "")),
        supplemental_answers=request.supplemental_answers,
        document_evidence=request.document_evidence,
        locale=locale,
    )
    return report, scheme


@router.post("/readiness/report", response_model=ApiResponse[ApplicationReadinessReport])
def get_readiness_report(
    request: ReadinessRequest,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[ApplicationReadinessReport]:
    report, _ = _resolve_readiness(request, accept_language, x_profile_token)
    return ApiResponse(message="Application readiness report generated.", data=report)


@router.post("/readiness/export")
def export_readiness_report(
    request: ReadinessRequest,
    export_format: str = Query(default="markdown", alias="format", pattern="^(markdown|json|blueprint)$"),
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> PlainTextResponse:
    report, scheme = _resolve_readiness(request, accept_language, x_profile_token)
    if export_format == "blueprint":
        content = build_plan(report, scheme, report.language).model_dump_json(indent=2)
        media = "application/json; charset=utf-8"
        filename = f"seva-sathi-blueprint-{report.scheme_id}.json"
    elif export_format == "json":
        content = format_readiness_json(report)
        media = "application/json; charset=utf-8"
        filename = f"seva-sathi-readiness-{report.scheme_id}.json"
    else:
        content = format_readiness_markdown(report)
        media = "text/markdown; charset=utf-8"
        filename = f"seva-sathi-readiness-{report.scheme_id}.md"

    return PlainTextResponse(
        content=content,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/deadlines", response_model=ApiResponse[list[DeadlineItem]])
def list_verified_deadlines(
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[list[DeadlineItem]]:
    settings = get_settings()
    locale = resolve_locale(accept_language)
    try:
        schemes = get_scheme_catalog_repository(settings).list_schemes()
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    items = [compute_deadline_item(s, locale=locale) for s in schemes]
    return ApiResponse(
        message="Deadline tracker loaded (verified dated deadlines only — no fabricated cutoffs).",
        data=items,
    )
