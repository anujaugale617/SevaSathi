"""Pydantic schemas for Application Readiness, Reports, Deadlines & Assisted Mode."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.constants import LocaleCode
from app.core.security import contains_unsafe_markup, sanitize_text
from app.schemas.phase3 import DocumentEvidenceEntry, DocumentIntelligenceReport
from app.schemas.facts import CitizenFacts
from app.schemas.profile import UniversalCitizenProfileInput
from app.schemas.scheme import EligibilityOutcome, SchemeEvaluationResponse

ReadinessStage = Literal[
    "ready_to_apply",
    "almost_ready",
    "blocked_prerequisites",
    "needs_eligibility_info",
    "not_eligible",
]

ActionPriority = Literal["P0_blocker", "P1_high", "P2_recommended"]

DeadlineStatus = Literal[
    "verified_deadline",
    "rolling_no_fixed_cutoff",
    "verify_official_portal",
    "expired",
]

HelperMode = Literal["csc_operator", "family_member"]
ConsentScope = Literal["read_profile", "evaluate_eligibility", "view_readiness"]


def _safe_text(value: object, field_name: str) -> str | None:
    if value is None:
        return None
    cleaned = sanitize_text(str(value))
    if cleaned and contains_unsafe_markup(cleaned):
        raise ValueError(f"{field_name} contains disallowed markup or script content.")
    return cleaned


class PrioritizedAction(BaseModel):
    order: int
    priority: ActionPriority
    category: Literal["eligibility", "conflict", "prerequisite", "document", "apply"]
    title: str
    detail: str
    related_ids: list[str] = Field(default_factory=list)


class ErrorPreventionFinding(BaseModel):
    code: str
    severity: Literal["blocker", "warning"]
    category: Literal[
        "missing_profile_info",
        "unresolved_follow_up",
        "profile_conflict",
        "incomplete_prerequisite",
        "document_issue",
    ]
    message: str
    fix_suggestion: str
    related_ids: list[str] = Field(default_factory=list)


class DeadlineItem(BaseModel):
    scheme_id: str
    short_name: str
    scheme_name: str
    status: DeadlineStatus
    verified_deadline_date: str | None = None
    days_remaining: int | None = None
    deadline_note: str
    last_verified_date: str
    official_application_url: str
    verification_status: str


class ScoreComponent(BaseModel):
    code: Literal["profile", "eligibility", "documents", "prerequisites"]
    points: int
    max_points: int
    done: int
    total: int


class ReadinessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: str | None = Field(default=None, max_length=64)
    profile: UniversalCitizenProfileInput | None = None
    facts: CitizenFacts | None = None
    scheme_id: str = Field(..., min_length=2, max_length=64)
    supplemental_answers: dict[str, bool | int | float | str | None] = Field(default_factory=dict)
    document_evidence: list[DocumentEvidenceEntry] = Field(default_factory=list, max_length=40)
    preferred_language: LocaleCode = "en"


class ApplicationReadinessReport(BaseModel):
    generated_at: datetime
    language: LocaleCode
    scheme_id: str
    readiness_stage: ReadinessStage
    readiness_stage_label: str
    readiness_score: int
    score_components: list[ScoreComponent] = Field(default_factory=list)
    can_proceed_to_apply: bool
    eligibility_authority: str = "python_deterministic_v2"
    ai_override_allowed: bool = False
    evaluation: SchemeEvaluationResponse
    document_intelligence: DocumentIntelligenceReport
    error_prevention_findings: list[ErrorPreventionFinding]
    prioritized_actions: list[PrioritizedAction]
    deadline: DeadlineItem
    verification_disclaimer: str
    ocr_performed: bool = False
    external_verification_performed: bool = False


class AssistedSessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: str = Field(..., min_length=3, max_length=64)
    helper_mode: HelperMode
    helper_label: str = Field(..., min_length=2, max_length=80)
    consent_granted: bool
    consent_scopes: list[ConsentScope] = Field(
        default_factory=lambda: ["read_profile", "evaluate_eligibility", "view_readiness"],
        min_length=1,
        max_length=3,
    )
    expires_in_hours: int = Field(default=2, ge=1, le=24)

    @field_validator("helper_label", mode="before")
    @classmethod
    def sanitize_label(cls, v: object) -> str:
        cleaned = _safe_text(v, "helper_label")
        if not cleaned or len(cleaned) < 2:
            raise ValueError("helper_label must be at least 2 safe characters.")
        return cleaned

    @field_validator("consent_scopes")
    @classmethod
    def deduplicate_scopes(cls, scopes: list[ConsentScope]) -> list[ConsentScope]:
        seen: list[ConsentScope] = []
        for s in scopes:
            if s not in seen:
                seen.append(s)
        return seen


class AssistedSessionPublic(BaseModel):
    session_id: str
    profile_id: str
    helper_mode: HelperMode
    helper_label: str
    consent_granted: bool
    consent_scopes: list[ConsentScope]
    consent_granted_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None
    is_active: bool
    storage_mode: str


class AssistedSessionCreatedResponse(BaseModel):
    session: AssistedSessionPublic
    access_token: str
    token_warning: str = (
        "Share this one-time assisted-access token only with the authorized CSC operator or family helper. "
        "Only its SHA-256 hash is stored on the server."
    )


class AssistedReadinessSummary(BaseModel):
    session_id: str
    helper_mode: HelperMode
    consent_scopes: list[ConsentScope]
    profile_alias: str | None
    citizen_categories: list[str]
    readiness: ApplicationReadinessReport
