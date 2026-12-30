"""Profile readiness scoring and cross-field consistency helpers."""

from __future__ import annotations

from app.schemas.profile import (
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
)
from app.services.localization import get_message


def evaluate_profile_readiness(
    profile: UniversalCitizenProfileInput,
) -> ProfileReadinessSummary:
    """Compute a transparent readiness summary without fabricating schemes."""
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
    if profile.display_name:
        score += 8
    if profile.education:
        score += 8
    if profile.occupations:
        score += 14
    if profile.income.annual_household_income_inr is not None or profile.income.income_bracket:
        score += 14
    if profile.family.household_size >= 1:
        score += 8

    # Optional sensitive categories and documents do not affect completion.
    if profile.preferred_language:
        score += 6
    if profile.location.village_or_city:
        score += 6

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


def profile_ai_facts(profile: UniversalCitizenProfileInput):
    """Allowlist eligibility data; contact, address, name and DOB never leave here."""
    from app.schemas.facts import CitizenFacts
    from app.schemas.profile import _compute_age_from_dob
    return CitizenFacts(
        age=_compute_age_from_dob(profile.date_of_birth) if profile.date_of_birth else profile.age,
        state=profile.location.state,
        district=profile.location.district,
        area_type=profile.location.area_type,
        gender=profile.details.gender,
        occupations=profile.occupations,
        custom_occupation=profile.custom_occupation,
        annual_income=profile.income.annual_household_income_inr,
        income_bracket=profile.income.income_bracket if profile.income.annual_household_income_inr is None else None,
        ration_card=None if profile.income.ration_card_type == "unknown" else profile.income.ration_card_type,
        household_size=profile.family.household_size,
        dependents=profile.family.dependents_count,
        education_level=profile.education.level if profile.education else None,
        course=profile.education.course if profile.education else None,
        course_year=profile.education.year if profile.education else None,
        institution_type=profile.education.institution_type if profile.education else None,
        disability=True if profile.details.sensitive_consent and "persons_with_disabilities" in profile.citizen_categories else None,
        documents={d.document_id: d.status for d in profile.documents},
    )
