"""STARK blueprint response. Separate because it builds on the readiness schemas."""

from __future__ import annotations

from pydantic import BaseModel

from app.core.constants import LocaleCode
from app.schemas.blueprint import ApplicationBlueprint
from app.schemas.phase3 import DocumentIntelligenceReport, StarkAIEnvelope
from app.schemas.scheme import EligibilityOutcome, SchemeSummary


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
    application_blueprint: ApplicationBlueprint
    ai_narrative: StarkAIEnvelope
    verification_disclaimer: str
