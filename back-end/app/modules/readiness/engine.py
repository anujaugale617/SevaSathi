"""Application Readiness, Error Prevention, Deadline Tracking & Export engine."""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from typing import Any

from app.core.constants import LocaleCode
from app.modules.document_validation.intelligence import (
    DOCUMENT_DEPENDENCIES,
    analyze_documents,
)
from app.modules.eligibility_engine.engine import RuleBasedEligibilityEngine
from app.schemas.phase3 import DocumentEvidenceEntry, DocumentIntelligenceReport
from app.schemas.phase4 import (
    ApplicationReadinessReport,
    DeadlineItem,
    DeadlineStatus,
    ErrorPreventionFinding,
    PrioritizedAction,
    ReadinessStage,
    ScoreComponent,
)
from app.schemas.profile import UniversalCitizenProfileInput
from app.schemas.scheme import SchemeEvaluationResponse

_STAGE_LABELS: dict[ReadinessStage, dict[LocaleCode, str]] = {
    "ready_to_apply": {
        "en": "Ready to Apply",
        "mr": "अर्जासाठी सज्ज",
        "hi": "आवेदन के लिए तैयार",
    },
    "almost_ready": {
        "en": "Almost Ready",
        "mr": "जवळपास सज्ज",
        "hi": "लगभग तैयार",
    },
    "blocked_prerequisites": {
        "en": "Blocked by Prerequisites",
        "mr": "आवश्यक कागदपत्रे अपूर्ण",
        "hi": "आवश्यक दस्तावेज़ अधूरे",
    },
    "needs_eligibility_info": {
        "en": "Needs Eligibility Info",
        "mr": "पात्रता माहिती आवश्यक",
        "hi": "पात्रता जानकारी आवश्यक",
    },
    "not_eligible": {
        "en": "Not Eligible",
        "mr": "अपात्र",
        "hi": "अपात्र",
    },
}


def _pick(val: Any, locale: LocaleCode) -> str:
    if isinstance(val, dict):
        return str(val.get(locale) or val.get("en") or "")
    return str(val or "")


def compute_deadline_item(scheme: dict[str, Any], locale: LocaleCode = "en") -> DeadlineItem:
    """Return strictly verified deadline state — never invents calendar dates."""
    raw_deadline = (scheme.get("source") or {}).get("verified_deadline_date")
    note = str(scheme.get("deadline_note") or "Check official portal for current dates.")
    last_verified = str(scheme.get("last_verified_date") or "unknown")
    official_url = str(scheme.get("official_application_url") or "")
    ver_status = str(scheme.get("verification_status") or "reference_verified")

    deadline_str: str | None = None
    days_remaining: int | None = None
    status: DeadlineStatus

    if raw_deadline:
        try:
            parsed = date.fromisoformat(str(raw_deadline))
            deadline_str = parsed.isoformat()
            days_remaining = (parsed - date.today()).days
            status = "expired" if days_remaining < 0 else "verified_deadline"
        except ValueError:
            status = "verify_official_portal"
    elif any(kw in note.lower() for kw in ("rolling", "open")):
        status = "rolling_no_fixed_cutoff"
    else:
        status = "verify_official_portal"

    return DeadlineItem(
        scheme_id=str(scheme["id"]),
        short_name=str(scheme["short_name"]),
        scheme_name=_pick(scheme["name"], locale),
        status=status,
        verified_deadline_date=deadline_str,
        days_remaining=days_remaining,
        deadline_note=note,
        last_verified_date=last_verified,
        official_application_url=official_url,
        verification_status=ver_status,
    )


def _score_components(
    profile: UniversalCitizenProfileInput,
    evaluation: SchemeEvaluationResponse,
    documents: DocumentIntelligenceReport,
) -> list[ScoreComponent]:
    """How prepared the application is. This is not a chance of approval."""
    unknown = profile._undetermined
    income = profile.income
    profile_facts = [
        profile.age is not None,
        bool(profile.location.state),
        bool(profile.location.district),
        "occupation" not in unknown,
        income.annual_household_income_inr is not None or income.income_bracket is not None,
    ]
    conditions = evaluation.conditions
    answered = [c for c in conditions if c.result != "UNKNOWN"]
    status = {i.document_id: i.status for i in documents.checklist}
    needed = {d for item in evaluation.scheme.required_documents for d in DOCUMENT_DEPENDENCIES.get(item, ())}
    not_eligible = evaluation.outcome == "not_eligible"

    def part(code: str, most: int, done: int, total: int) -> ScoreComponent:
        share = done / total if total else 1
        return ScoreComponent(code=code, points=int(most * share), max_points=most, done=done, total=total)  # type: ignore[arg-type]

    return [
        part("profile", 20, sum(profile_facts), len(profile_facts)),
        # Preparing for a scheme whose rules are not met earns nothing here.
        part("eligibility", 30, 0 if not_eligible else len(answered), len(conditions)),
        part("documents", 40, documents.ready_count, documents.total_required),
        part("prerequisites", 10, sum(status.get(d) == "available" for d in needed), len(needed)),
    ]


def build_readiness_report(
    profile: UniversalCitizenProfileInput,
    scheme: dict[str, Any],
    verification_disclaimer: str,
    supplemental_answers: dict[str, Any] | None = None,
    document_evidence: list[DocumentEvidenceEntry] | None = None,
    locale: LocaleCode = "en",
) -> ApplicationReadinessReport:
    """Combine Python eligibility, Document Intelligence, Error Prevention & Deadlines."""
    evaluation = RuleBasedEligibilityEngine().evaluate_scheme(
        profile=profile,
        scheme=scheme,
        supplemental_answers=supplemental_answers or {},
        locale=locale,
    )
    doc_intel = analyze_documents(
        profile=profile,
        scheme=scheme,
        evidence=document_evidence or [],
        locale=locale,
    )
    deadline = compute_deadline_item(scheme, locale=locale)

    findings: list[ErrorPreventionFinding] = []
    actions: list[PrioritizedAction] = []

    def add_action(
        priority: str,
        category: str,
        title: str,
        detail: str,
        related_ids: list[str] | None = None,
    ) -> None:
        actions.append(
            PrioritizedAction(
                order=len(actions) + 1,
                priority=priority,  # type: ignore[arg-type]
                category=category,  # type: ignore[arg-type]
                title=title,
                detail=detail,
                related_ids=related_ids or [],
            )
        )

    # 1. Missing profile info checks
    if profile.date_of_birth is None:
        findings.append(
            ErrorPreventionFinding(
                code="ERR_DOB_MISSING",
                severity="warning",
                category="missing_profile_info",
                message="Exact date of birth is not recorded (only approximate age provided).",
                fix_suggestion="Add exact DOB matching your Aadhaar / birth certificate to prevent age-cutoff errors.",
                related_ids=["date_of_birth"],
            )
        )
    if profile.income.annual_household_income_inr is None:
        findings.append(
            ErrorPreventionFinding(
                code="ERR_INCOME_EXACT_MISSING",
                severity="warning",
                category="missing_profile_info",
                message="Exact annual household income in INR is not entered.",
                fix_suggestion="Enter exact annual income from your income certificate to avoid bracket straddling.",
                related_ids=["annual_household_income_inr"],
            )
        )
    if not profile.location.pincode:
        findings.append(
            ErrorPreventionFinding(
                code="ERR_PINCODE_MISSING",
                severity="warning",
                category="missing_profile_info",
                message="6-digit pincode is not filled in your profile.",
                fix_suggestion="Add your 6-digit pincode so address checks match your residence proof.",
                related_ids=["pincode"],
            )
        )

    # 2. Profile conflicts
    for idx, conflict in enumerate(evaluation.conflicts, start=1):
        findings.append(
            ErrorPreventionFinding(
                code=f"ERR_CONFLICT_{idx:02d}",
                severity="blocker",
                category="profile_conflict",
                message=conflict,
                fix_suggestion="Resolve conflicting entries in your Citizen Profile before starting the application.",
            )
        )
        add_action(
            "P0_blocker",
            "conflict",
            "Resolve profile conflict",
            conflict,
        )

    # 3. Unresolved eligibility follow-up questions
    if evaluation.outcome == "more_info_required":
        for fq in evaluation.follow_up_questions:
            findings.append(
                ErrorPreventionFinding(
                    code=f"ERR_UNKNOWN_{fq.answer_key.upper()}",
                    severity="blocker",
                    category="unresolved_follow_up",
                    message=f"Eligibility rule unanswered: {fq.question}",
                    fix_suggestion="Answer this question in Scheme Finder / Eligibility Check before applying.",
                    related_ids=[fq.answer_key],
                )
            )
        add_action(
            "P0_blocker",
            "eligibility",
            f"Answer {len(evaluation.follow_up_questions)} eligibility question(s)",
            "Missing eligibility answers stay UNKNOWN and block final readiness.",
            [q.answer_key for q in evaluation.follow_up_questions],
        )

    # 4. Incomplete prerequisite chain check
    status_by_doc = {item.document_id: item.status for item in doc_intel.checklist}
    for item in doc_intel.checklist:
        if not item.required_for_scheme:
            continue
        for prereq in DOCUMENT_DEPENDENCIES.get(item.document_id, ()):
            prereq_status = status_by_doc.get(prereq, "not_declared")
            if prereq_status != "available" and item.status != "available":
                findings.append(
                    ErrorPreventionFinding(
                        code=f"ERR_PREREQ_{prereq.upper()}_FOR_{item.document_id.upper()}",
                        severity="blocker",
                        category="incomplete_prerequisite",
                        message=f"'{item.document_id}' depends on prerequisite '{prereq}' which is currently '{prereq_status}'.",
                        fix_suggestion=f"Prepare or fix '{prereq}' first before applying for '{item.document_id}'.",
                        related_ids=[prereq, item.document_id],
                    )
                )
                add_action(
                    "P0_blocker",
                    "prerequisite",
                    f"Complete prerequisite: {prereq.replace('_', ' ').title()}",
                    f"Needed before obtaining or verifying {item.label}.",
                    [prereq, item.document_id],
                )

    # 5. Document Intelligence issues (expired, mismatch, duplicate, missing)
    for iss in doc_intel.issues:
        sev = "blocker" if iss.severity == "high" else "warning"
        findings.append(
            ErrorPreventionFinding(
                code=f"ERR_DOC_{iss.issue_type.upper()}_{iss.issue_id.upper()}",
                severity=sev,  # type: ignore[arg-type]
                category="document_issue",
                message=iss.summary,
                fix_suggestion=iss.corrective_action,
                related_ids=iss.document_ids,
            )
        )
        add_action(
            "P0_blocker" if iss.severity == "high" else "P1_high",
            "document",
            iss.summary,
            iss.corrective_action,
            iss.document_ids,
        )

    # 6. Verified deadline check (expired verified deadline blocks applying)
    if deadline.status == "expired":
        findings.append(
            ErrorPreventionFinding(
                code="ERR_DEADLINE_EXPIRED",
                severity="blocker",
                category="document_issue",
                message=f"Verified deadline ({deadline.verified_deadline_date}) has passed.",
                fix_suggestion=f"Check {deadline.official_application_url} for the next official cycle.",
                related_ids=[deadline.scheme_id],
            )
        )

    # Final prioritized action
    if evaluation.outcome == "not_eligible":
        add_action(
            "P0_blocker",
            "eligibility",
            "Scheme marked Not Eligible by Python rules",
            "Review failed conditions below or choose another matching scheme. AI cannot override this result.",
        )
    elif deadline.status == "verify_official_portal":
        add_action(
            "P2_recommended",
            "apply",
            "Confirm live deadline on official portal",
            f"Deadline is seasonal/state-specific. Verify dates at {deadline.official_application_url}.",
        )

    blockers_count = sum(1 for f in findings if f.severity == "blocker")

    if evaluation.outcome == "not_eligible":
        stage: ReadinessStage = "not_eligible"
        can_proceed = False
    elif evaluation.outcome == "more_info_required":
        stage = "needs_eligibility_info"
        can_proceed = False
    elif blockers_count > 0:
        stage = "blocked_prerequisites"
        can_proceed = False
    elif len(findings) == 0 and doc_intel.ready_count == doc_intel.total_required:
        stage = "ready_to_apply"
        can_proceed = True
        add_action(
            "P2_recommended",
            "apply",
            f"Proceed to official portal ({evaluation.scheme.short_name})",
            f"All checked prerequisites look ready. Submit at {evaluation.scheme.official_application_url}.",
        )
    else:
        stage = "almost_ready"
        can_proceed = True
        add_action(
            "P2_recommended",
            "apply",
            "Double-check warnings, then apply",
            f"No hard blockers found. Submit at {evaluation.scheme.official_application_url} after reviewing minor notes.",
        )

    # Sort actions P0 -> P1 -> P2 and re-number cleanly
    prio_rank = {"P0_blocker": 0, "P1_high": 1, "P2_recommended": 2}
    actions.sort(key=lambda a: prio_rank[a.priority])
    for idx, act in enumerate(actions, start=1):
        act.order = idx

    components = _score_components(profile, evaluation, doc_intel)
    composite_score = sum(c.points for c in components)

    return ApplicationReadinessReport(
        generated_at=datetime.now(timezone.utc),
        language=locale,
        scheme_id=evaluation.scheme.id,
        readiness_stage=stage,
        readiness_stage_label=_STAGE_LABELS[stage].get(locale, _STAGE_LABELS[stage]["en"]),
        readiness_score=composite_score,
        score_components=components,
        can_proceed_to_apply=can_proceed,
        evaluation=evaluation,
        document_intelligence=doc_intel,
        error_prevention_findings=findings,
        prioritized_actions=actions,
        deadline=deadline,
        verification_disclaimer=verification_disclaimer,
        ocr_performed=False,
        external_verification_performed=False,
    )


def format_readiness_markdown(report: ApplicationReadinessReport) -> str:
    """Render a clean downloadable plain-text/Markdown readiness report."""
    ev = report.evaluation
    sc = ev.scheme
    lines = [
        "# SEVA SATHI — Application Readiness Report",
        "",
        f"- **Generated (UTC):** {report.generated_at.isoformat()}",
        f"- **Scheme:** {_pick(sc.name, report.language)} ({sc.short_name})",
        f"- **Ministry / Department:** {sc.ministry} — {sc.department}",
        f"- **Jurisdiction:** {sc.jurisdiction}",
        f"- **Readiness Stage:** {report.readiness_stage_label} ({report.readiness_score}%)",
        f"- **Can Proceed to Apply:** {'Yes' if report.can_proceed_to_apply else 'No'}",
        f"- **Eligibility Outcome (Python Authority):** {ev.outcome_label} (`{ev.outcome}`)",
        f"- **AI Override Allowed:** No (`ai_override_allowed: false`)",
        "",
        "",
        "## Preparation Score (not a chance of approval)",
        *[f"- {c.code}: {c.points}/{c.max_points} ({c.done} of {c.total})" for c in report.score_components],
        "",
        "## Benefits",
        _pick(sc.benefits, report.language),
        "",
        "## Eligibility Conditions",
    ]
    for c in ev.conditions:
        lines.append(f"- **[{c.result}]** {c.label} — Actual: `{c.actual}` ({c.explanation})")

    lines.extend(["", "## Document Checklist (Preparation Order)"])
    for item in report.document_intelligence.checklist:
        deps = f" (depends on: {', '.join(item.depends_on)})" if item.depends_on else ""
        lines.append(
            f"{item.preparation_step_order}. **{item.label}** — Status: `{item.status}`, "
            f"Provenance: `{item.provenance}`{deps}"
        )

    lines.extend(["", "## Error Prevention Findings"])
    if report.error_prevention_findings:
        for f in report.error_prevention_findings:
            lines.append(f"- **[{f.severity.upper()}] {f.code}:** {f.message} — Fix: {f.fix_suggestion}")
    else:
        lines.append("- No errors or blockers detected.")

    lines.extend(["", "## Prioritized Next Actions"])
    for a in report.prioritized_actions:
        lines.append(f"{a.order}. **[{a.priority}] {a.title}** — {a.detail}")

    lines.extend(
        [
            "",
            "## Deadline & Official Sources",
            f"- **Deadline Status:** `{report.deadline.status}`"
            + (f" ({report.deadline.verified_deadline_date})" if report.deadline.verified_deadline_date else ""),
            f"- **Deadline Note:** {report.deadline.deadline_note}",
            f"- **Official Portal:** {sc.official_application_url}",
            f"- **Primary Reference:** {sc.source.primary_reference}",
            f"- **Last Verified Date:** {sc.last_verified_date}",
            f"- **OCR Performed:** No | **Live Govt API Verification:** No",
            "",
            f"> {report.verification_disclaimer}",
            "",
        ]
    )
    return "\n".join(lines)


def format_readiness_json(report: ApplicationReadinessReport) -> str:
    return json.dumps(report.model_dump(mode="json"), ensure_ascii=False, indent=2)
