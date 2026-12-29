"""Pydantic schemas for Phase 3: Document Intelligence & STARK AI."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.constants import LocaleCode, VALID_DOCUMENT_IDS
from app.core.security import contains_unsafe_markup, sanitize_text
from app.schemas.profile import DocumentStatus, UniversalCitizenProfileInput
from app.schemas.scheme import EligibilityOutcome, SchemeSummary

ProvenanceType = Literal[
    "self_reported",
    "document_supported",
    "digitally_verified",
    "unknown",
]

ChecklistCategory = Literal["common", "occupation_specific", "scheme_specific"]

IssueSeverity = Literal["high", "medium", "low"]

IssueType = Literal[
    "missing",
    "not_declared",
    "expired",
    "duplicate",
    "name_mismatch",
    "dob_mismatch",
    "address_mismatch",
    "provenance_conflict",
]

ReviewStatus = Literal["pending_review", "acknowledged", "resolved"]

StarkCapability = Literal[
    "scheme_blueprint",
    "document_guide",
    "journey_map",
    "language_translator",
    "readiness_report",
]

GeminiStatus = Literal[
    "ready",
    "generated",
    "blocked_no_api_key",
    "error_provider_unavailable",
]


def _safe_opt_text(value: object, field_name: str) -> str | None:
    if value is None:
        return None
    cleaned = sanitize_text(str(value))
    if cleaned and contains_unsafe_markup(cleaned):
        raise ValueError(f"{field_name} contains disallowed markup or script content.")
    return cleaned


class DocumentEvidenceEntry(BaseModel):
    """Declared document metadata for consistency checking (never stores raw ID numbers)."""

    model_config = ConfigDict(extra="forbid")

    document_id: str = Field(..., min_length=2, max_length=64)
    status: DocumentStatus = "missing"
    provenance: ProvenanceType = "self_reported"
    holder_name: str | None = Field(default=None, max_length=120)
    date_of_birth: date | None = None
    address_district: str | None = Field(default=None, max_length=80)
    address_state: str | None = Field(default=None, max_length=80)
    address_pincode: str | None = Field(default=None, max_length=6)
    expiry_date: date | None = None
    file_hash_sha256: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=200)

    @field_validator("document_id")
    @classmethod
    def check_doc_id(cls, v: str) -> str:
        if v not in VALID_DOCUMENT_IDS:
            raise ValueError(f"Unknown document_id: {v}")
        return v

    @field_validator("holder_name", "address_district", "address_state", "note", mode="before")
    @classmethod
    def sanitize_meta(cls, v: object, info) -> str | None:
        return _safe_opt_text(v, info.field_name)

    @field_validator("address_pincode", mode="before")
    @classmethod
    def check_pincode(cls, v: object) -> str | None:
        cleaned = _safe_opt_text(v, "address_pincode")
        if cleaned and (len(cleaned) != 6 or not cleaned.isdigit()):
            raise ValueError("address_pincode must be exactly 6 digits.")
        return cleaned


class ChecklistItem(BaseModel):
    document_id: str
    label: str
    category: ChecklistCategory
    status: DocumentStatus | Literal["not_declared"]
    provenance: ProvenanceType
    depends_on: list[str] = Field(default_factory=list)
    preparation_step_order: int
    preparation_tip: str
    required_for_scheme: bool


class ConsistencyIssue(BaseModel):
    issue_id: str
    issue_type: IssueType
    severity: IssueSeverity
    document_ids: list[str]
    field: str
    summary: str
    details: str
    corrective_action: str
    review_status: ReviewStatus = "pending_review"


class DocumentDependencyNode(BaseModel):
    document_id: str
    label: str
    depends_on: list[str]
    unlocks: list[str]
    status: str
    order: int


class FieldProvenanceSummary(BaseModel):
    field: str
    value_preview: str
    provenance: ProvenanceType


class DocumentIntelligenceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: str | None = Field(default=None, max_length=64)
    profile: UniversalCitizenProfileInput | None = None
    scheme_id: str | None = Field(default=None, max_length=64)
    document_evidence: list[DocumentEvidenceEntry] = Field(default_factory=list, max_length=40)
    preferred_language: LocaleCode = "en"


class DocumentIntelligenceReport(BaseModel):
    scheme_id: str | None = None
    checklist: list[ChecklistItem]
    dependency_map: list[DocumentDependencyNode]
    preparation_order: list[str]
    issues: list[ConsistencyIssue]
    provenance_summary: list[FieldProvenanceSummary]
    readiness_score: int
    ready_count: int
    total_required: int
    ocr_performed: bool = False
    external_verification_performed: bool = False


class UploadValidationRequest(BaseModel):
    """Validates an uploaded file safely via base64 + magic bytes (no disk storage, no OCR)."""

    model_config = ConfigDict(extra="forbid")

    document_id: str = Field(..., min_length=2, max_length=64)
    filename: str = Field(..., min_length=1, max_length=160)
    content_type: str = Field(..., min_length=3, max_length=80)
    content_base64: str = Field(..., min_length=1, max_length=3_000_000)
    existing_hashes: list[str] = Field(default_factory=list, max_length=30)

    @field_validator("document_id")
    @classmethod
    def check_doc_id(cls, v: str) -> str:
        if v not in VALID_DOCUMENT_IDS:
            raise ValueError(f"Unknown document_id: {v}")
        return v


class UploadValidationResponse(BaseModel):
    valid: bool
    document_id: str
    sanitized_filename: str
    detected_format: str
    size_bytes: int
    sha256: str
    is_duplicate: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    ocr_performed: bool = False
    external_verification_performed: bool = False
    file_stored: bool = False


class StarkBlueprintRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: str | None = Field(default=None, max_length=64)
    profile: UniversalCitizenProfileInput | None = None
    scheme_id: str = Field(..., min_length=2, max_length=64)
    supplemental_answers: dict[str, bool | int | float | str | None] = Field(default_factory=dict)
    document_evidence: list[DocumentEvidenceEntry] = Field(default_factory=list, max_length=40)
    preferred_language: LocaleCode = "en"
    include_ai_explanation: bool = False


class StarkGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    capability: StarkCapability
    scheme_id: str = Field(..., min_length=2, max_length=64)
    profile_id: str | None = Field(default=None, max_length=64)
    profile: UniversalCitizenProfileInput | None = None
    supplemental_answers: dict[str, bool | int | float | str | None] = Field(default_factory=dict)
    document_evidence: list[DocumentEvidenceEntry] = Field(default_factory=list, max_length=40)
    target_language: LocaleCode = "en"
    user_question: str | None = Field(default=None, max_length=500)

    @field_validator("user_question", mode="before")
    @classmethod
    def sanitize_question(cls, v: object) -> str | None:
        return _safe_opt_text(v, "user_question")


class StarkAIEnvelope(BaseModel):
    status: GeminiStatus
    configured: bool
    sdk: str = "google-genai"
    model: str
    capability: StarkCapability
    language: LocaleCode
    text: str | None = None
    blocked_reason: str | None = None
    error_detail: str | None = None
    authority_notice: str = (
        "Python deterministic eligibility engine is the sole authority. "
        "STARK AI cannot override eligibility outcomes."
    )


class StarkBlueprintResponse(BaseModel):
    scheme: SchemeSummary
    language: LocaleCode
    eligibility_outcome: EligibilityOutcome
    eligibility_outcome_label: str
    eligibility_authority: str = "python_deterministic_v2"
    ai_override_allowed: bool = False
    scheme_blueprint: dict[str, object]
    document_guide: dict[str, object]
    journey_map: list[dict[str, object]]
    language_translator: dict[str, object]
    readiness_report: dict[str, object]
    document_intelligence: DocumentIntelligenceReport
    ai_narrative: StarkAIEnvelope
    verification_disclaimer: str
