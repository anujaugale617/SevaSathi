"""What a citizen has told STARK so far. Every field is optional.

A profile needs all its required answers; these facts do not. Anything still
unanswered reaches the rule engine as "not known", never as a guess.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.constants import INDIAN_STATES, VALID_DOCUMENT_IDS, VALID_OCCUPATION_IDS
from app.schemas.profile import (
    AreaType,
    DocumentItem,
    DocumentStatus,
    EducationInfo,
    EducationLevel,
    FamilyDetails,
    IncomeBracket,
    IncomeInfo,
    InstitutionType,
    LocationInfo,
    MaritalStatus,
    RationCardType,
    UniversalCitizenProfileInput,
    check_safe_string,
)

Interest = Literal[
    "education", "farming", "income_support", "pension", "health", "insurance",
    "business", "training", "work_benefits", "women_family", "disability",
]

FARM_WORK = {"farmer", "agricultural_worker", "animal_husbandry_dairy", "fisher"}
UNORGANISED_WORK = {
    "agricultural_worker", "daily_wage_worker", "construction_worker", "domestic_worker",
    "street_vendor", "artisan_craftsperson", "gig_delivery_worker",
}


class CitizenFacts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    age: int | None = Field(default=None, ge=0, le=120)
    state: str | None = None
    district: str | None = Field(default=None, min_length=2, max_length=80)
    area_type: AreaType | None = None
    gender: Literal["female", "male", "other"] | None = None
    marital_status: MaritalStatus | None = None
    occupations: list[str] = Field(default_factory=list, max_length=16)
    custom_occupation: str | None = Field(default=None, max_length=80)
    annual_income: int | None = Field(default=None, ge=0, le=50_000_000)
    income_at_most: int | None = Field(default=None, ge=0, le=50_000_000)
    income_bracket: IncomeBracket | None = None
    ration_card: RationCardType | None = None
    income_tax_payer: bool | None = None
    household_size: int | None = Field(default=None, ge=1, le=30)
    dependents: int | None = Field(default=None, ge=0, le=29)
    education_level: EducationLevel | None = None
    course: str | None = Field(default=None, max_length=80)
    course_year: int | None = Field(default=None, ge=1, le=10)
    institution_type: InstitutionType | None = None
    disability: bool | None = None
    interests: list[Interest] = Field(default_factory=list, max_length=11)
    documents: dict[str, DocumentStatus] = Field(default_factory=dict)

    @field_validator("state")
    @classmethod
    def known_state(cls, v: str | None) -> str | None:
        if v is not None and v not in INDIAN_STATES:
            raise ValueError("Unknown state.")
        return v

    @field_validator("occupations")
    @classmethod
    def known_occupations(cls, values: list[str]) -> list[str]:
        if any(v not in VALID_OCCUPATION_IDS for v in values):
            raise ValueError("Unknown occupation.")
        return list(dict.fromkeys(values))

    @field_validator("documents")
    @classmethod
    def known_documents(cls, values: dict[str, DocumentStatus]) -> dict[str, DocumentStatus]:
        if any(k not in VALID_DOCUMENT_IDS for k in values):
            raise ValueError("Unknown document.")
        return values

    @field_validator("district", "custom_occupation", "course")
    @classmethod
    def safe_text(cls, v: str | None, info) -> str | None:
        return check_safe_string(v, info.field_name)

    def to_profile(self) -> UniversalCitizenProfileInput:
        """A profile for evaluation only. It is never stored."""
        work = set(self.occupations)
        categories: list[str] = []
        unknown: set[str] = set()

        def group(category: str, yes: bool, known: bool) -> None:
            if yes:
                categories.append(category)
            elif not known:
                unknown.add(category)

        age = self.age
        group("women", self.gender == "female", self.gender is not None)
        group("children_adolescents", age is not None and age < 18, age is not None)
        group(
            "students_youth",
            "student" in work or (age is not None and 15 <= age <= 29),
            bool(work) and age is not None,
        )
        group("farmers_agricultural_workers", bool(work & FARM_WORK), bool(work))
        group("unorganised_daily_wage_workers", bool(work & UNORGANISED_WORK), bool(work))
        group("senior_citizens", age is not None and age >= 60, age is not None)
        group("persons_with_disabilities", bool(self.disability), self.disability is not None)
        if not work:
            unknown.add("occupation")
        if self.income_tax_payer is None:
            unknown.add("income_tax_payer")

        ration = self.ration_card or "unknown"
        level = self.education_level
        profile = UniversalCitizenProfileInput.model_construct(
            age=age,
            citizen_categories=categories,
            occupations=list(self.occupations),
            custom_occupation=self.custom_occupation,
            location=LocationInfo.model_construct(
                state=self.state or "", district=self.district or "", area_type=self.area_type or "rural"
            ),
            income=IncomeInfo.model_construct(
                annual_household_income_inr=self.annual_income,
                income_bracket=self.income_bracket if self.annual_income is None else None,
                ration_card_type=ration,
                has_bpl_status=ration in {"bpl", "aay"},
                is_income_tax_payer=bool(self.income_tax_payer),
            ),
            family=FamilyDetails.model_construct(
                household_size=self.household_size or 1,
                marital_status=self.marital_status or "prefer_not_to_say",
                dependents_count=self.dependents or 0,
            ),
            education=EducationInfo(
                level=level, course=self.course, year=self.course_year, institution_type=self.institution_type
            ) if level else None,
            documents=[DocumentItem(document_id=k, status=v) for k, v in self.documents.items()],
            consent_acknowledged=False,
        )
        profile._undetermined = frozenset(unknown)
        profile._interests = tuple(self.interests)
        profile._income_at_most = self.income_at_most
        return profile
