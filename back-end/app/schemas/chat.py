"""Schemas for the STARK conversational assistant."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.constants import LocaleCode
from app.core.security import sanitize_text
from app.schemas.facts import CitizenFacts

AnswerValue = bool | int | float


class InterviewState(BaseModel):
    """The whole conversation state. The browser keeps it; the server stores nothing."""

    model_config = ConfigDict(extra="forbid")

    facts: CitizenFacts = Field(default_factory=CitizenFacts)
    answers: dict[str, AnswerValue] = Field(default_factory=dict, max_length=60)
    skipped: list[str] = Field(default_factory=list, max_length=80)
    pending: str | None = Field(default=None, max_length=80)


class InterviewRequest(InterviewState):
    action: Literal["start", "message", "choose", "skip"] = "message"
    value: bool | int | float | str | list[str] | None = None
    offered: list[str] = Field(default_factory=list, max_length=12, description="Documents shown with the question.")


class InterviewOption(BaseModel):
    value: str
    label: str


class InterviewQuestion(BaseModel):
    field: str
    kind: Literal["choice", "multi", "select", "number", "boolean"]
    text: str
    options: list[InterviewOption] = Field(default_factory=list)


class InterviewReply(InterviewState):
    question: InterviewQuestion | None = None
    updated: list[str] = Field(default_factory=list, description="Facts changed by this message.")
    can_recommend: bool = False
    complete: bool = False
    possible_count: int = 0
    groups: list[str] = Field(default_factory=list, description="Citizen groups that follow from the facts.")


class ChatTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["visitor", "assistant"]
    text: str = Field(..., min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=1, max_length=600)
    history: list[ChatTurn] = Field(default_factory=list, max_length=8)
    preferred_language: LocaleCode = "en"
    interview: InterviewRequest | None = None
    profile_id: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def profile_only_in_interview(self):
        if self.profile_id and self.interview is None:
            raise ValueError("Saved profiles are only used in scheme interviews.")
        return self

    @field_validator("message", mode="before")
    @classmethod
    def clean_message(cls, v: object) -> object:
        return (sanitize_text(v) or "") if isinstance(v, str) else v


class ChatSource(BaseModel):
    scheme_id: str
    name: str
    official_url: str
    last_verified_date: str


class ChatResponse(BaseModel):
    status: Literal["generated", "catalog_only"]
    answer: str
    language: LocaleCode
    sources: list[ChatSource]
    identifiers_removed: bool = False
    eligibility_decided: Literal[False] = False
    interview: InterviewReply | None = None
