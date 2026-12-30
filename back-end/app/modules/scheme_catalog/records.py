"""Strict checks for a scheme record before it may enter the catalog."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

from app.core.constants import (
    INDIAN_STATES,
    VALID_CITIZEN_CATEGORY_IDS,
    VALID_DOCUMENT_IDS,
    VALID_OCCUPATION_IDS,
)
from app.schemas.common import LocalizedText
from app.schemas.facts import Interest

# Government bodies whose official sites are not on gov.in or nic.in.
_OTHER_OFFICIAL_HOSTS = {"maandhan.in", "www.jansamarth.in", "nsmny.mahait.org"}
_INTEREST = TypeAdapter(Interest)


def is_official_url(url: str) -> bool:
    parts = urlparse(url)
    host = parts.hostname or ""
    return parts.scheme == "https" and (host.endswith((".gov.in", ".nic.in")) or host in _OTHER_OFFICIAL_HOSTS)


def _official(url: str) -> str:
    if not is_official_url(url):
        raise ValueError(f"Not an official https address: {url}")
    return url


class Rule(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    type: Literal[
        "state_any", "category_any", "occupation_any", "age_min", "age_range", "income_max",
        "income_tax_payer", "bpl_status", "supplemental_bool", "supplemental_number_min", "any_of",
    ]
    label: LocalizedText | None = None
    question: LocalizedText | None = None
    mandatory: bool = True
    values: list[str] | None = None
    value: int | None = None
    min: float | None = None
    max: float | None = None
    expected: bool | None = None
    key: str | None = Field(default=None, max_length=80)
    alternative_key: str | None = Field(default=None, max_length=80)
    evidence: list[str] | None = None
    rules: list["Rule"] | None = None

    @model_validator(mode="after")
    def complete(self) -> "Rule":
        needs: dict[str, tuple[str, ...]] = {
            "state_any": ("values",), "category_any": ("values",), "occupation_any": ("values",),
            "age_min": ("value",), "age_range": ("min", "max"), "income_max": ("value",),
            "income_tax_payer": ("expected",), "bpl_status": ("expected",),
            "supplemental_bool": ("key", "expected", "question"),
            "supplemental_number_min": ("key", "min", "question"), "any_of": ("rules",),
        }
        absent = [n for n in needs[self.type] if getattr(self, n) in (None, [])]
        if absent:
            raise ValueError(f"Rule {self.id} ({self.type}) needs: {', '.join(absent)}")
        known = {
            "state_any": set(INDIAN_STATES),
            "category_any": VALID_CITIZEN_CATEGORY_IDS,
            "occupation_any": VALID_OCCUPATION_IDS,
        }.get(self.type)
        if known is not None and not set(self.values or []) <= known:
            raise ValueError(f"Rule {self.id} has an unknown value.")
        if not set(self.evidence or []) <= VALID_DOCUMENT_IDS:
            raise ValueError(f"Rule {self.id} names an unknown document.")
        return self


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid")

    primary_reference: str
    official_portal: str
    verification_method: str
    references: list[str] = Field(default_factory=list)
    guideline_url: str | None = None
    helpline: str | None = None
    note: str | None = None
    verified_deadline_date: date | None = None

    @field_validator("primary_reference", "official_portal", "guideline_url")
    @classmethod
    def official(cls, v: str | None) -> str | None:
        return None if v is None else _official(v)

    @field_validator("references")
    @classmethod
    def all_official(cls, v: list[str]) -> list[str]:
        return [_official(u) for u in v]


class SchemeRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=64)
    short_name: str = Field(min_length=2)
    name: LocalizedText
    ministry: str = Field(min_length=2)
    department: str = Field(min_length=2)
    jurisdiction: str = Field(min_length=2)
    level: Literal["central", "state"]
    states: list[str]
    citizen_categories: list[str] = Field(min_length=1)
    target_occupations: list[str]
    benefits: LocalizedText
    objective: LocalizedText
    benefit_types: list[str] = Field(min_length=1)
    required_documents: list[str] = Field(min_length=1)
    document_notes: str | None = None
    application_steps: list[LocalizedText] = Field(min_length=1)
    official_application_url: str
    source: Source
    effective_date: str | None = None
    effective_date_note: str | None = None
    last_verified_date: date
    verification_status: Literal["reference_verified", "needs_confirmation"]
    deadline_note: str | None = None
    rules: list[Rule] = Field(min_length=1)

    @model_validator(mode="after")
    def consistent(self) -> "SchemeRecord":
        _official(self.official_application_url)
        for topic in self.benefit_types:
            _INTEREST.validate_python(topic)
        for values, known in (
            (self.required_documents, VALID_DOCUMENT_IDS),
            (self.citizen_categories, VALID_CITIZEN_CATEGORY_IDS),
            (self.target_occupations, VALID_OCCUPATION_IDS),
            (self.states, set(INDIAN_STATES)),
        ):
            if not set(values) <= known:
                raise ValueError(f"Unknown value in {values}")
        if self.last_verified_date > date.today():
            raise ValueError("last_verified_date is in the future.")
        residence = {s for r in self.rules if r.type == "state_any" for s in r.values or []}
        if self.level == "state" and (not self.states or residence != set(self.states)):
            raise ValueError("A state scheme needs its states and a matching state_any rule.")
        if len({r.id for r in self.rules}) != len(self.rules):
            raise ValueError("Rule ids must be unique.")
        return self


def check_catalog(schemes: list[dict[str, Any]]) -> None:
    for raw in schemes:
        SchemeRecord.model_validate(raw)
    ids = [s["id"] for s in schemes]
    if len(set(ids)) != len(ids):
        raise ValueError("Scheme ids must be unique.")
