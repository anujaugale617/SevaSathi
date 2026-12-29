"""Universal Citizen Profile Pydantic schemas and strict validators."""

from __future__ import annotations

from datetime import date, datetime, timezone
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.constants import (
    DOCUMENT_STATUSES,
    LocaleCode,
    VALID_CITIZEN_CATEGORY_IDS,
    VALID_DOCUMENT_IDS,
    VALID_OCCUPATION_IDS,
)
from app.core.security import contains_unsafe_markup, sanitize_text

_PINCODE_RE = re.compile(r"^\d{6}$")
_CSC_CODE_RE = re.compile(r"^[A-Za-z0-9_-]{3,24}$")

DocumentStatus = Literal["available", "missing", "expired", "mismatch"]
AreaType = Literal["rural", "urban"]
EntryMode = Literal["citizen", "csc_operator"]
MaritalStatus = Literal["single", "married", "widowed", "separated", "prefer_not_to_say"]
RationCardType = Literal["none", "apl", "bpl", "aay", "phh", "unknown"]
IncomeBracket = Literal[
    "under_100k",
    "100k_to_250k",
    "250k_to_500k",
    "500k_to_800k",
    "above_800k",
]


def _check_safe_string(value: str | None, field_name: str) -> str | None:
    cleaned = sanitize_text(value)
    if cleaned and contains_unsafe_markup(cleaned):
        raise ValueError(f"{field_name} contains disallowed markup or script content.")
    return cleaned


def _compute_age_from_dob(dob: date, today: date | None = None) -> int:
    ref = today or date.today()
    years = ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))
    return years


class LocationInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    sub_district: str | None = Field(default=None, max_length=80)
    village_or_city: str | None = Field(default=None, max_length=100)
    area_type: AreaType = "rural"
    pincode: str | None = Field(default=None, max_length=6)

    @field_validator("state", "district", "sub_district", "village_or_city", mode="before")
    @classmethod
    def sanitize_location_text(cls, v: object, info) -> str | None:
        if v is None:
            return None
        return _check_safe_string(str(v), info.field_name)

    @field_validator("pincode", mode="before")
    @classmethod
    def validate_pincode(cls, v: object) -> str | None:
        cleaned = sanitize_text(str(v)) if v is not None else None
        if not cleaned:
            return None
        if not _PINCODE_RE.match(cleaned):
            raise ValueError("Pincode must be exactly 6 digits.")
        return cleaned


class IncomeInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    annual_household_income_inr: int | None = Field(default=None, ge=0, le=50_000_000)
    income_bracket: IncomeBracket | None = None
    ration_card_type: RationCardType = "unknown"
    has_bpl_status: bool = False
    is_income_tax_payer: bool = False

    @model_validator(mode="after")
    def require_income_or_bracket(self) -> "IncomeInfo":
        if self.annual_household_income_inr is None and self.income_bracket is None:
            raise ValueError(
                "Provide either annual_household_income_inr or income_bracket."
            )
        return self


class FamilyDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")

    household_size: int = Field(..., ge=1, le=30)
    marital_status: MaritalStatus = "prefer_not_to_say"
    dependents_count: int = Field(default=0, ge=0, le=29)
    children_count: int = Field(default=0, ge=0, le=20)
    senior_members_count: int = Field(default=0, ge=0, le=20)
    has_person_with_disability_in_family: bool = False
    is_single_parent_household: bool = False

    @model_validator(mode="after")
    def validate_family_counts(self) -> "FamilyDetails":
        if self.dependents_count > self.household_size:
            raise ValueError("dependents_count cannot exceed household_size.")
        if self.children_count + self.senior_members_count > self.household_size:
            raise ValueError(
                "children_count plus senior_members_count cannot exceed household_size."
            )
        return self


class DocumentItem(BaseModel):
    """Stores document readiness status only — never raw government ID numbers."""

    model_config = ConfigDict(extra="forbid")

    document_id: str = Field(..., min_length=2, max_length=64)
    status: DocumentStatus = "missing"
    note: str | None = Field(default=None, max_length=200)

    @field_validator("document_id")
    @classmethod
    def validate_document_id(cls, v: str) -> str:
        if v not in VALID_DOCUMENT_IDS:
            raise ValueError(f"Unknown document_id: {v}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in DOCUMENT_STATUSES:
            raise ValueError(f"Invalid document status: {v}")
        return v

    @field_validator("note", mode="before")
    @classmethod
    def sanitize_note(cls, v: object) -> str | None:
        if v is None:
            return None
        return _check_safe_string(str(v), "note")


class UniversalCitizenProfileInput(BaseModel):
    """Validated input model for creating or updating a Universal Citizen Profile."""

    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(
        default=None,
        max_length=100,
        description="Optional alias or demo name. Do not enter real sensitive citizen PII in Phase 1.",
    )
    preferred_language: LocaleCode = "en"
    entry_mode: EntryMode = "citizen"
    csc_center_code: str | None = Field(default=None, max_length=24)

    date_of_birth: date | None = None
    age: int | None = Field(default=None, ge=0, le=120)

    citizen_categories: list[str] = Field(..., min_length=1, max_length=7)
    occupations: list[str] = Field(..., min_length=1, max_length=16)
    custom_occupation: str | None = Field(default=None, max_length=80)

    location: LocationInfo
    income: IncomeInfo
    family: FamilyDetails
    documents: list[DocumentItem] = Field(default_factory=list, max_length=25)
    consent_acknowledged: bool = True

    @field_validator("display_name", "custom_occupation", mode="before")
    @classmethod
    def sanitize_text_fields(cls, v: object, info) -> str | None:
        if v is None:
            return None
        return _check_safe_string(str(v), info.field_name)

    @field_validator("csc_center_code", mode="before")
    @classmethod
    def validate_csc_code(cls, v: object) -> str | None:
        cleaned = sanitize_text(str(v)) if v is not None else None
        if not cleaned:
            return None
        if not _CSC_CODE_RE.match(cleaned):
            raise ValueError(
                "csc_center_code must be 3-24 characters using letters, numbers, '-' or '_'."
            )
        return cleaned.upper()

    @field_validator("citizen_categories")
    @classmethod
    def validate_citizen_categories(cls, values: list[str]) -> list[str]:
        unique: list[str] = []
        for item in values:
            if item not in VALID_CITIZEN_CATEGORY_IDS:
                raise ValueError(
                    f"Unsupported citizen category '{item}'. Must be one of the 7 approved categories."
                )
            if item not in unique:
                unique.append(item)
        return unique

    @field_validator("occupations")
    @classmethod
    def validate_occupations(cls, values: list[str]) -> list[str]:
        unique: list[str] = []
        for item in values:
            if item not in VALID_OCCUPATION_IDS:
                raise ValueError(f"Unsupported occupation id '{item}'.")
            if item not in unique:
                unique.append(item)
        return unique

    @field_validator("documents")
    @classmethod
    def deduplicate_documents(cls, items: list[DocumentItem]) -> list[DocumentItem]:
        seen: set[str] = set()
        result: list[DocumentItem] = []
        for doc in items:
            if doc.document_id in seen:
                raise ValueError(
                    f"Duplicate document entry for '{doc.document_id}'."
                )
            seen.add(doc.document_id)
            result.append(doc)
        return result

    @model_validator(mode="after")
    def validate_age_and_dob(self) -> "UniversalCitizenProfileInput":
        if self.date_of_birth is None and self.age is None:
            raise ValueError("Provide either date_of_birth or age.")

        if self.date_of_birth is not None:
            if self.date_of_birth > date.today():
                raise ValueError("date_of_birth cannot be in the future.")
            derived_age = _compute_age_from_dob(self.date_of_birth)
            if derived_age < 0 or derived_age > 120:
                raise ValueError("Derived age from date_of_birth must be between 0 and 120.")
            if self.age is not None and abs(self.age - derived_age) > 1:
                raise ValueError(
                    "Provided age does not match date_of_birth."
                )
            self.age = derived_age

        if "other" in self.occupations and not self.custom_occupation:
            raise ValueError(
                "custom_occupation is required when 'other' is selected."
            )

        if self.entry_mode == "citizen":
            self.csc_center_code = None

        return self


class ProfileReadinessSummary(BaseModel):
    completion_percent: int
    documents_available: int
    documents_missing: int
    documents_expired: int
    documents_mismatch: int
    readiness_stage: Literal["starter", "in_progress", "application_ready"]
    warnings: list[str] = Field(default_factory=list)


class UniversalCitizenProfileRecord(BaseModel):
    profile_id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    storage_mode: Literal["in_memory_phase1", "sqlite", "postgresql"] = "in_memory_phase1"
    profile: UniversalCitizenProfileInput
    readiness: ProfileReadinessSummary
