"""The personalised application blueprint: one plan from eligibility to after submission."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.phase4 import DeadlineStatus, ScoreComponent
from app.schemas.scheme import ConditionEvaluation, EligibilityOutcome, FollowUpQuestion


class BlueprintOverview(BaseModel):
    scheme_id: str
    name: str
    ministry: str
    department: str
    level: str
    states: list[str]
    objective: str | None
    benefits: str
    sources: list[str]
    last_verified_date: str
    verification_status: str
    verification_note: str | None


class BlueprintEligibility(BaseModel):
    outcome: EligibilityOutcome
    outcome_label: str
    explanation: str
    satisfied: list[ConditionEvaluation]
    failed: list[ConditionEvaluation]
    unknown: list[ConditionEvaluation]
    needs_verification: list[ConditionEvaluation]
    questions: list[FollowUpQuestion]


class BlueprintDocument(BaseModel):
    document_id: str
    label: str
    status: str
    required: bool
    issued_by: str
    how_to_get: str
    depends_on: list[str]


class BlueprintDocuments(BaseModel):
    items: list[BlueprintDocument]
    ready_count: int
    total_required: int
    note: str | None


class BlueprintStep(BaseModel):
    order: int
    kind: Literal["prepare_document", "official_step"]
    title: str
    detail: str | None = None


class BlueprintAccess(BaseModel):
    portal: str
    guideline_url: str | None
    helpline: str | None
    deadline_status: DeadlineStatus
    deadline_date: str | None
    deadline_note: str


class BlueprintReadiness(BaseModel):
    score: int
    stage_label: str
    components: list[ScoreComponent]
    note: str


class BlueprintAction(BaseModel):
    order: int
    kind: Literal["not_eligible", "answer", "document", "confirm", "apply", "after"]
    title: str
    detail: str | None = None
    url: str | None = None


class ApplicationBlueprint(BaseModel):
    overview: BlueprintOverview
    eligibility: BlueprintEligibility
    documents: BlueprintDocuments
    workflow: list[BlueprintStep]
    access: BlueprintAccess
    readiness: BlueprintReadiness
    action_plan: list[BlueprintAction] = Field(default_factory=list)
    disclaimer: str
