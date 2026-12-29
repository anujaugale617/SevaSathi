"""Pydantic schemas for Scheme Discovery & Deterministic Eligibility Engine (Phase 2)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.constants import LocaleCode
from app.schemas.common import LocalizedText
from app.schemas.profile import UniversalCitizenProfileInput

ConditionResult = Literal["PASS", "FAIL", "UNKNOWN"]
EligibilityOutcome = Literal["eligible", "not_eligible", "more_info_required"]


class SchemeSourceInfo(BaseModel):
    primary_reference: str
    official_portal: str
    verification_method: str


class SchemeSummary(BaseModel):
    id: str
    short_name: str
    name: LocalizedText
    ministry: str
    department: str
    jurisdiction: str
    level: str
    citizen_categories: list[str]
    target_occupations: list[str]
    benefits: LocalizedText
    required_documents: list[str]
    official_application_url: str
    source: SchemeSourceInfo
    effective_date: str | None = None
    effective_date_note: str | None = None
    last_verified_date: str
    verification_status: str
    deadline_note: str | None = None


class SchemeDetail(SchemeSummary):
    document_notes: str | None = None
    application_steps: list[str] = Field(default_factory=list)
    rules_count: int = 0


class ConditionEvaluation(BaseModel):
    rule_id: str
    label: str
    result: ConditionResult
    mandatory: bool
    expected: str
    actual: str
    explanation: str
    follow_up_question: str | None = None
    answer_key: str | None = None
    answer_type: Literal["boolean", "number"] | None = None


class FollowUpQuestion(BaseModel):
    answer_key: str
    answer_type: Literal["boolean", "number"]
    question: str
    scheme_ids: list[str]


class DocumentReadinessBreakdown(BaseModel):
    required: list[str]
    available: list[str]
    missing: list[str]
    expired: list[str]
    mismatch: list[str]
    not_declared: list[str]


class SchemeEvaluationResponse(BaseModel):
    scheme: SchemeSummary
    outcome: EligibilityOutcome
    outcome_label: str
    matched_count: int
    failed_count: int
    unknown_count: int
    conditions: list[ConditionEvaluation]
    follow_up_questions: list[FollowUpQuestion]
    documents: DocumentReadinessBreakdown
    conflicts: list[str] = Field(default_factory=list)
    ai_override_allowed: bool = False


class EligibilityEvaluationRequest(BaseModel):
    """Accepts either an existing Phase 1 profile_id or an inline profile payload."""

    model_config = ConfigDict(extra="forbid")

    profile_id: str | None = Field(default=None, max_length=64)
    profile: UniversalCitizenProfileInput | None = None
    scheme_ids: list[str] | None = Field(default=None, max_length=30)
    category_filter: str | None = Field(default=None, max_length=64)
    occupation_filter: str | None = Field(default=None, max_length=64)
    include_non_matching_categories: bool = True
    supplemental_answers: dict[str, bool | int | float | str | None] = Field(
        default_factory=dict
    )
    preferred_language: LocaleCode = "en"

    @field_validator("supplemental_answers")
    @classmethod
    def validate_supplemental_bounds(
        cls, values: dict[str, Any]
    ) -> dict[str, Any]:
        if len(values) > 50:
            raise ValueError("Too many supplemental answers supplied (max 50).")
        for k, v in values.items():
            if not k or len(k) > 80:
                raise ValueError("Invalid supplemental answer key.")
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                if v < 0 or v > 100_000_000:
                    raise ValueError(f"Supplemental numeric value for '{k}' is out of range.")
        return values


class MultiSchemeFinderResponse(BaseModel):
    catalog_version: str
    verification_disclaimer: str
    evaluated_count: int
    eligible_count: int
    not_eligible_count: int
    more_info_count: int
    profile_conflicts: list[str]
    results: list[SchemeEvaluationResponse]
    aggregated_follow_ups: list[FollowUpQuestion]
    engine: str = "python_deterministic_v2"
    ai_override_allowed: bool = False
