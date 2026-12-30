"""STARK AI Application Architect — builds verified structured data for all 5 capabilities.

The deterministic Python eligibility engine & verified scheme catalog produce every
fact, outcome, dependency order, and document check. Gemini LLM (when configured)
only layers plain-language explanations and translation on top — never overriding facts.
"""

from __future__ import annotations

from typing import Any

from app.core.config import Settings
from app.core.constants import LocaleCode
from app.modules.readiness.engine import build_readiness_report
from app.modules.stark_ai.blueprint import build_plan
from app.modules.stark_ai.client import StarkAIClient
from app.schemas.phase3 import (
    DocumentEvidenceEntry,
    StarkAIEnvelope,
)
from app.schemas.stark import StarkBlueprintResponse
from app.schemas.profile import UniversalCitizenProfileInput


def _pick(localized: Any, locale: LocaleCode) -> str:
    if isinstance(localized, dict):
        return str(localized.get(locale) or localized.get("en") or "")
    return str(localized or "")


def build_application_blueprint(
    settings: Settings,
    profile: UniversalCitizenProfileInput,
    scheme: dict[str, Any],
    verification_disclaimer: str,
    supplemental_answers: dict[str, Any] | None = None,
    document_evidence: list[DocumentEvidenceEntry] | None = None,
    locale: LocaleCode = "en",
    include_ai_explanation: bool = False,
) -> StarkBlueprintResponse:
    """Assemble the full 5-capability Application Architect blueprint."""
    # 1. Authority: the readiness engine runs the Python rules and document checks once.
    report = build_readiness_report(
        profile=profile,
        scheme=scheme,
        verification_disclaimer=verification_disclaimer,
        supplemental_answers=supplemental_answers,
        document_evidence=document_evidence,
        locale=locale,
    )
    evaluation = report.evaluation

    # 2. Document Intelligence (dynamic checklist, dependency map, consistency checker)
    doc_report = report.document_intelligence

    # Capability 1: Scheme Blueprint
    scheme_blueprint: dict[str, object] = {
        "scheme_id": evaluation.scheme.id,
        "short_name": evaluation.scheme.short_name,
        "title": _pick(scheme["name"], locale),
        "ministry": evaluation.scheme.ministry,
        "department": evaluation.scheme.department,
        "jurisdiction": evaluation.scheme.jurisdiction,
        "benefits": _pick(scheme["benefits"], locale),
        "eligibility_outcome": evaluation.outcome,
        "eligibility_outcome_label": evaluation.outcome_label,
        "matched_count": evaluation.matched_count,
        "failed_count": evaluation.failed_count,
        "unknown_count": evaluation.unknown_count,
        "conditions": [c.model_dump(mode="json") for c in evaluation.conditions],
        "follow_up_questions": [q.model_dump(mode="json") for q in evaluation.follow_up_questions],
        "official_application_url": evaluation.scheme.official_application_url,
        "last_verified_date": evaluation.scheme.last_verified_date,
        "effective_date": evaluation.scheme.effective_date,
        "effective_date_note": evaluation.scheme.effective_date_note,
        "deadline_note": evaluation.scheme.deadline_note,
    }

    # Capability 2: Document Guide
    document_guide: dict[str, object] = {
        "common_documents": [
            c.model_dump(mode="json") for c in doc_report.checklist if c.category == "common"
        ],
        "occupation_specific_documents": [
            c.model_dump(mode="json")
            for c in doc_report.checklist
            if c.category == "occupation_specific"
        ],
        "scheme_specific_documents": [
            c.model_dump(mode="json")
            for c in doc_report.checklist
            if c.category == "scheme_specific"
        ],
        "document_notes": scheme.get("document_notes"),
        "dependency_map": [n.model_dump(mode="json") for n in doc_report.dependency_map],
    }

    # Capability 3: Journey Map (certificate preparation order + official steps)
    journey_map: list[dict[str, object]] = []
    step_num = 1
    for node in doc_report.dependency_map:
        if node.status != "available":
            journey_map.append(
                {
                    "step": step_num,
                    "phase": "prepare_certificate",
                    "title": node.label,
                    "status": node.status,
                    "depends_on": node.depends_on,
                    "detail": (
                        f"Depends on: {', '.join(node.depends_on)}"
                        if node.depends_on
                        else "Primary prerequisite — prepare first."
                    ),
                }
            )
            step_num += 1
    for app_step in scheme.get("application_steps", []):
        journey_map.append(
            {
                "step": step_num,
                "phase": "apply",
                "title": _pick(app_step, locale),
                "status": "pending",
                "depends_on": [],
                "detail": f"Official portal: {evaluation.scheme.official_application_url}",
            }
        )
        step_num += 1

    # Capability 4: Language Translator (verified localized catalog snapshots + LLM flag)
    language_translator: dict[str, object] = {
        "active_language": locale,
        "supported_languages": ["en", "mr", "hi"],
        "verified_translations": {
            code: {
                "name": _pick(scheme["name"], code),  # type: ignore[arg-type]
                "benefits": _pick(scheme["benefits"], code),  # type: ignore[arg-type]
            }
            for code in ("en", "mr", "hi")
        },
        "live_ai_translation_available": settings.is_gemini_configured,
    }

    # Capability 5: Readiness Report
    next_actions: list[str] = []
    if evaluation.outcome == "not_eligible":
        next_actions.append(
            "This scheme is marked Not Eligible by deterministic rules. Review failed conditions or explore other matching schemes."
        )
    elif evaluation.outcome == "more_info_required":
        next_actions.append(
            f"Answer {len(evaluation.follow_up_questions)} pending follow-up question(s) to finalize eligibility."
        )
    for iss in doc_report.issues[:4]:
        next_actions.append(iss.corrective_action)
    if not next_actions:
        next_actions.append(
            f"All checked prerequisites are ready. Proceed to apply via {evaluation.scheme.official_application_url}."
        )

    readiness_report: dict[str, object] = {
        "eligibility_outcome": evaluation.outcome,
        "eligibility_outcome_label": evaluation.outcome_label,
        "document_readiness_score": doc_report.readiness_score,
        "required_docs_ready": f"{doc_report.ready_count}/{doc_report.total_required}",
        "open_issues_count": len(doc_report.issues),
        "high_severity_issues": sum(1 for i in doc_report.issues if i.severity == "high"),
        "profile_conflicts": evaluation.conflicts,
        "next_actions": next_actions,
        "ocr_performed": False,
        "external_verification_performed": False,
    }

    # Optional Gemini LLM explanation (never faked!)
    client = StarkAIClient(settings)
    if include_ai_explanation:
        ai_context = {
            "scheme_blueprint": scheme_blueprint,
            "readiness_report": readiness_report,
            "document_issues": [i.model_dump(mode="json") for i in doc_report.issues],
        }
        ai_envelope = client.generate(
            capability="scheme_blueprint",
            context=ai_context,
            locale=locale,
        )
    else:
        ai_envelope = StarkAIEnvelope(
            status="ready" if settings.is_gemini_configured else "blocked_no_api_key",
            configured=settings.is_gemini_configured,
            model=settings.gemini_model,
            capability="scheme_blueprint",
            language=locale,
            text=None,
            blocked_reason=(
                None
                if settings.is_gemini_configured
                else "GEMINI_API_KEY is not configured in back-end/.env. Live AI generation is blocked; deterministic blueprint data is shown."
            ),
        )

    return StarkBlueprintResponse(
        scheme=evaluation.scheme,
        language=locale,
        eligibility_outcome=evaluation.outcome,
        eligibility_outcome_label=evaluation.outcome_label,
        eligibility_authority="python_deterministic_v2",
        ai_override_allowed=False,
        scheme_blueprint=scheme_blueprint,
        document_guide=document_guide,
        journey_map=journey_map,
        language_translator=language_translator,
        readiness_report=readiness_report,
        document_intelligence=doc_report,
        application_blueprint=build_plan(report, scheme, locale),
        ai_narrative=ai_envelope,
        verification_disclaimer=verification_disclaimer,
    )
