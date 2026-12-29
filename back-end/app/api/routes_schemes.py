"""Scheme Discovery & Deterministic Eligibility API routes (Phase 2)."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Query, status

from app.core.config import get_settings
from app.core.constants import VALID_CITIZEN_CATEGORY_IDS, VALID_OCCUPATION_IDS
from app.modules.eligibility_engine.engine import (
    RuleBasedEligibilityEngine,
    detect_profile_conflicts,
)
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import (
    get_eligibility_audit_repository,
    get_profile_repository,
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.scheme import (
    EligibilityEvaluationRequest,
    FollowUpQuestion,
    MultiSchemeFinderResponse,
    SchemeDetail,
    SchemeSourceInfo,
)
from app.services.localization import resolve_locale

router = APIRouter(tags=["schemes & eligibility"])


def _get_loader():
    return get_scheme_catalog_repository(get_settings())


def _to_detail(raw: dict) -> SchemeDetail:
    return SchemeDetail(
        id=str(raw["id"]),
        short_name=str(raw["short_name"]),
        name=raw["name"],
        ministry=str(raw["ministry"]),
        department=str(raw["department"]),
        jurisdiction=str(raw["jurisdiction"]),
        level=str(raw.get("level", "central")),
        citizen_categories=list(raw.get("citizen_categories", [])),
        target_occupations=list(raw.get("target_occupations", [])),
        benefits=raw["benefits"],
        required_documents=list(raw.get("required_documents", [])),
        official_application_url=str(raw["official_application_url"]),
        source=SchemeSourceInfo(**raw["source"]),
        effective_date=raw.get("effective_date"),
        effective_date_note=raw.get("effective_date_note"),
        last_verified_date=str(raw["last_verified_date"]),
        verification_status=str(raw["verification_status"]),
        deadline_note=raw.get("deadline_note"),
        document_notes=raw.get("document_notes"),
        application_steps=list(raw.get("application_steps", [])),
        rules_count=len(raw.get("rules", [])),
    )


@router.get("/schemes", response_model=ApiResponse[dict[str, object]])
def list_schemes(
    q: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None, max_length=64),
    occupation: str | None = Query(default=None, max_length=64),
    jurisdiction: str | None = Query(default=None, max_length=64),
) -> ApiResponse[dict[str, object]]:
    if category and category not in VALID_CITIZEN_CATEGORY_IDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Unsupported citizen category '{category}'.",
        )
    if occupation and occupation not in VALID_OCCUPATION_IDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Unsupported occupation '{occupation}'.",
        )

    loader = _get_loader()
    try:
        raw_list = loader.list_schemes(
            category_id=category,
            occupation_id=occupation,
            query=q,
            jurisdiction=jurisdiction,
        )
        meta = loader.get_catalog_meta()
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    return ApiResponse(
        message="Scheme catalog loaded.",
        data={
            "catalog": meta,
            "count": len(raw_list),
            "schemes": [_to_detail(item).model_dump() for item in raw_list],
        },
    )


@router.get("/schemes/{scheme_id}", response_model=ApiResponse[SchemeDetail])
def get_scheme_detail(scheme_id: str) -> ApiResponse[SchemeDetail]:
    loader = _get_loader()
    try:
        raw = loader.get_scheme(scheme_id)
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Scheme '{scheme_id}' was not found in the verified catalog.",
        )
    return ApiResponse(message="Scheme details loaded.", data=_to_detail(raw))


@router.post("/eligibility/evaluate", response_model=ApiResponse[MultiSchemeFinderResponse])
def evaluate_eligibility(
    request: EligibilityEvaluationRequest,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[MultiSchemeFinderResponse]:
    locale = resolve_locale(accept_language or request.preferred_language)
    settings = get_settings()

    # Resolve profile either from active repository (in-memory or PostgreSQL) or inline payload
    profile = request.profile
    resolved_profile_id: str | None = request.profile_id if request.profile is None else None
    if profile is None and request.profile_id:
        try:
            repo = get_profile_repository(settings)
            record = repo.get(request.profile_id)
        except (DatabaseNotConfiguredError, DatabaseConnectionError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Profile '{request.profile_id}' not found.",
            )
        profile = record.profile

    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide either profile_id or an inline profile object.",
        )

    if request.category_filter and request.category_filter not in VALID_CITIZEN_CATEGORY_IDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Unsupported category_filter '{request.category_filter}'.",
        )
    if request.occupation_filter and request.occupation_filter not in VALID_OCCUPATION_IDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Unsupported occupation_filter '{request.occupation_filter}'.",
        )

    loader = get_scheme_catalog_repository(settings)
    try:
        meta = loader.get_catalog_meta()
        if request.scheme_ids:
            schemes = []
            for sid in request.scheme_ids:
                found = loader.get_scheme(sid)
                if not found:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Scheme '{sid}' not found.",
                    )
                schemes.append(found)
        else:
            schemes = loader.list_schemes(
                category_id=request.category_filter,
                occupation_id=request.occupation_filter,
            )
            if not request.include_non_matching_categories and not request.category_filter:
                cat_set = set(profile.citizen_categories)
                schemes = [
                    s for s in schemes if cat_set.intersection(s.get("citizen_categories", []))
                ]
    except DatabaseConnectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    engine = RuleBasedEligibilityEngine()
    results = engine.evaluate_profile(
        profile=profile,
        schemes=schemes,
        supplemental_answers=request.supplemental_answers,
        locale=locale,
    )

    # Persist immutable PASS/FAIL/UNKNOWN audit rows when PostgreSQL is active
    audit_repo = get_eligibility_audit_repository(settings)
    if audit_repo is not None:
        try:
            audit_repo.record_evaluations(
                profile_id=resolved_profile_id,
                results=results,
                supplemental_answers=request.supplemental_answers,
                locale=locale,
            )
        except DatabaseConnectionError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc

    # Aggregate follow-up questions across all "more_info_required" schemes
    follow_map: dict[str, FollowUpQuestion] = {}
    for res in results:
        for fq in res.follow_up_questions:
            if fq.answer_key in follow_map:
                if res.scheme.id not in follow_map[fq.answer_key].scheme_ids:
                    follow_map[fq.answer_key].scheme_ids.append(res.scheme.id)
            else:
                follow_map[fq.answer_key] = fq.model_copy(deep=True)

    conflicts = detect_profile_conflicts(profile)
    eligible_count = sum(1 for r in results if r.outcome == "eligible")
    not_eligible_count = sum(1 for r in results if r.outcome == "not_eligible")
    more_info_count = sum(1 for r in results if r.outcome == "more_info_required")

    payload = MultiSchemeFinderResponse(
        catalog_version=str(meta["catalog_version"]),
        verification_disclaimer=str(meta["verification_disclaimer"]),
        evaluated_count=len(results),
        eligible_count=eligible_count,
        not_eligible_count=not_eligible_count,
        more_info_count=more_info_count,
        profile_conflicts=conflicts,
        results=results,
        aggregated_follow_ups=list(follow_map.values()),
    )
    return ApiResponse(message="Eligibility evaluated deterministically.", data=payload)
