"""Profile readiness scoring and cross-field consistency helpers."""

from __future__ import annotations

from app.core.constants import VALID_DOCUMENT_IDS
from app.schemas.profile import (
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
)
from app.services.localization import get_message


def evaluate_profile_readiness(
    profile: UniversalCitizenProfileInput,
) -> ProfileReadinessSummary:
    """Compute a transparent Phase 1 readiness summary without fabricating schemes."""
    locale = profile.preferred_language
    warnings: list[str] = []

    age = profile.age if profile.age is not None else 0
    if age < 18 and "senior_citizens" in profile.citizen_categories:
        warnings.append(get_message("warn_minor_senior_conflict", locale))
    if age >= 60 and "children_adolescents" in profile.citizen_categories:
        warnings.append(get_message("warn_senior_child_conflict", locale))

    available = sum(1 for d in profile.documents if d.status == "available")
    missing = sum(1 for d in profile.documents if d.status == "missing")
    expired = sum(1 for d in profile.documents if d.status == "expired")
    mismatch = sum(1 for d in profile.documents if d.status == "mismatch")

    if not profile.documents:
        warnings.append(get_message("warn_no_documents", locale))
    if expired > 0:
        warnings.append(get_message("warn_doc_expired", locale))
    if mismatch > 0:
        warnings.append(get_message("warn_doc_mismatch", locale))

    # Weighted profile completeness (out of 100)
    score = 0
    if profile.age is not None or profile.date_of_birth is not None:
        score += 18
    if profile.location.state and profile.location.district:
        score += 18
    if profile.citizen_categories:
        score += 16
    if profile.occupations:
        score += 14
    if profile.income.annual_household_income_inr is not None or profile.income.income_bracket:
        score += 14
    if profile.family.household_size >= 1:
        score += 8

    # Up to 12 points from document readiness declarations
    if profile.documents:
        declared_ratio = min(1.0, len(profile.documents) / max(1, min(6, len(VALID_DOCUMENT_IDS))))
        quality_ratio = available / max(1, len(profile.documents))
        score += round((declared_ratio * 6) + (quality_ratio * 6))

    completion_percent = max(0, min(100, score))

    if completion_percent >= 85 and expired == 0 and mismatch == 0 and available >= 3:
        stage = "application_ready"
    elif completion_percent >= 50:
        stage = "in_progress"
    else:
        stage = "starter"

    return ProfileReadinessSummary(
        completion_percent=completion_percent,
        documents_available=available,
        documents_missing=missing,
        documents_expired=expired,
        documents_mismatch=mismatch,
        readiness_stage=stage,
        warnings=warnings,
    )
