"""Builds the application blueprint from the rule engine, document and readiness results.

Every fact comes from those modules and the catalog. No AI text is used here.
"""

from __future__ import annotations

from typing import Any

from app.core.constants import DISCLAIMER, LocaleCode
from app.schemas.blueprint import (
    ApplicationBlueprint,
    BlueprintAccess,
    BlueprintAction,
    BlueprintDocument,
    BlueprintDocuments,
    BlueprintEligibility,
    BlueprintOverview,
    BlueprintReadiness,
    BlueprintStep,
)
from app.schemas.phase4 import ApplicationReadinessReport

_COPY: dict[LocaleCode, dict[str, str]] = {
    "en": {
        "score_note": "This score shows how prepared the application is. It is not a chance of approval.",
        "not_eligible": "Look at the conditions that are not met",
        "not_eligible_detail": "The published rules do not match your answers. Correct any wrong answer, or choose another scheme.",
        "answer": "Answer {n} more question(s) about this scheme",
        "get": "Get this document: {label}",
        "renew": "Renew this document: {label}",
        "fix": "Correct the details on: {label}",
        "confirm_doc": "Check whether you have: {label}",
        "from": "From: {issuer}. {tip}",
        "confirm": "Confirm the scheme is open and check the last date",
        "apply": "Apply through the official route",
        "apply_detail": "SEVA SATHI does not submit applications. Follow the official steps in this plan.",
        "after": "After you submit, keep the receipt or application number",
        "after_detail": "Use it to check the status on the official portal or at the office. Never pay anyone to approve it.",
    },
    "hi": {
        "score_note": "यह अंक दिखाता है कि आवेदन की तैयारी कितनी हुई है। यह मंज़ूरी की संभावना नहीं है।",
        "not_eligible": "जो शर्तें पूरी नहीं हैं उन्हें देखें",
        "not_eligible_detail": "प्रकाशित नियम आपके जवाबों से मेल नहीं खाते। कोई जवाब गलत हो तो सुधारें, या दूसरी योजना चुनें।",
        "answer": "इस योजना के बारे में {n} और सवाल का जवाब दें",
        "get": "यह दस्तावेज़ बनवाएँ: {label}",
        "renew": "यह दस्तावेज़ नया कराएँ: {label}",
        "fix": "इसमें जानकारी ठीक कराएँ: {label}",
        "confirm_doc": "देखें कि यह आपके पास है या नहीं: {label}",
        "from": "कहाँ से: {issuer}। {tip}",
        "confirm": "पक्का करें कि योजना खुली है और अंतिम तारीख देखें",
        "apply": "आधिकारिक तरीके से आवेदन करें",
        "apply_detail": "सेवा साथी आवेदन जमा नहीं करता। इस योजना के आधिकारिक चरणों का पालन करें।",
        "after": "जमा करने के बाद रसीद या आवेदन संख्या सँभालकर रखें",
        "after_detail": "इससे आधिकारिक पोर्टल या कार्यालय में स्थिति जानें। मंज़ूरी के लिए किसी को पैसे न दें।",
    },
    "mr": {
        "score_note": "हे गुण अर्जाची तयारी किती झाली ते दाखवतात. ही मंजुरीची शक्यता नाही.",
        "not_eligible": "पूर्ण न झालेल्या अटी पाहा",
        "not_eligible_detail": "प्रकाशित नियम तुमच्या उत्तरांशी जुळत नाहीत. एखादे उत्तर चुकले असल्यास दुरुस्त करा, किंवा दुसरी योजना निवडा.",
        "answer": "या योजनेबद्दल आणखी {n} प्रश्नांची उत्तरे द्या",
        "get": "हे कागदपत्र काढा: {label}",
        "renew": "या कागदपत्राचे नूतनीकरण करा: {label}",
        "fix": "यातील माहिती दुरुस्त करा: {label}",
        "confirm_doc": "हे तुमच्याकडे आहे का ते पाहा: {label}",
        "from": "कुठून: {issuer}. {tip}",
        "confirm": "योजना सुरू असल्याची खात्री करा आणि शेवटची तारीख पाहा",
        "apply": "अधिकृत पद्धतीने अर्ज करा",
        "apply_detail": "सेवा साथी अर्ज सादर करत नाही. या आराखड्यातील अधिकृत पायऱ्या पाळा.",
        "after": "अर्ज सादर केल्यावर पावती किंवा अर्ज क्रमांक जपून ठेवा",
        "after_detail": "त्याद्वारे अधिकृत पोर्टलवर किंवा कार्यालयात स्थिती तपासा. मंजुरीसाठी कोणालाही पैसे देऊ नका.",
    },
}
_DOCUMENT_ACTION = {"missing": "get", "expired": "renew", "mismatch": "fix", "not_declared": "confirm_doc"}


def _pick(value: Any, locale: LocaleCode) -> str:
    return str((value.get(locale) or value.get("en") or "") if isinstance(value, dict) else value or "")


def build_plan(
    report: ApplicationReadinessReport, scheme: dict[str, Any], locale: LocaleCode
) -> ApplicationBlueprint:
    copy = _COPY[locale]
    evaluation = report.evaluation
    summary = evaluation.scheme
    source = summary.source
    checklist = sorted(report.document_intelligence.checklist, key=lambda i: i.preparation_step_order)
    labels = {i.document_id: i.label for i in checklist}
    required = [i for i in checklist if i.required_for_scheme]
    # Prerequisites matter only while a required document still depends on them.
    unlock = {d for i in required if i.status != "available" for d in i.depends_on}
    relevant = [i for i in checklist if i.required_for_scheme or i.document_id in unlock]
    pending = [i for i in relevant if i.status != "available"]

    def how(item) -> str:
        return copy["from"].format(issuer=item.issued_by, tip=item.preparation_tip)

    def task(item) -> str:
        return copy[_DOCUMENT_ACTION[item.status]].format(label=item.label)

    workflow = [("prepare_document", task(i), how(i)) for i in pending]
    workflow += [("official_step", _pick(s, locale), None) for s in scheme.get("application_steps", [])]

    actions: list[dict[str, Any]] = []
    portal = summary.official_application_url
    if evaluation.outcome == "not_eligible":
        actions.append({"kind": "not_eligible", "title": copy["not_eligible"], "detail": copy["not_eligible_detail"]})
    else:
        if evaluation.unknown_count:
            actions.append({"kind": "answer", "title": copy["answer"].format(n=evaluation.unknown_count)})
        actions += [{"kind": "document", "title": task(i), "detail": how(i)} for i in pending]
        if summary.verification_status != "reference_verified" or report.deadline.status != "rolling_no_fixed_cutoff":
            actions.append({"kind": "confirm", "title": copy["confirm"], "url": portal})
        actions.append({"kind": "apply", "title": copy["apply"], "detail": copy["apply_detail"], "url": portal})
        actions.append({"kind": "after", "title": copy["after"], "detail": copy["after_detail"]})

    by_result = lambda wanted: [c for c in evaluation.conditions if c.result == wanted]  # noqa: E731
    return ApplicationBlueprint(
        overview=BlueprintOverview(
            scheme_id=summary.id,
            name=_pick(scheme["name"], locale),
            ministry=summary.ministry,
            department=summary.department,
            level=summary.level,
            states=summary.states,
            objective=_pick(scheme.get("objective"), locale) or None,
            benefits=_pick(scheme["benefits"], locale),
            sources=list(dict.fromkeys([*source.references, source.primary_reference, source.official_portal])),
            last_verified_date=summary.last_verified_date,
            verification_status=summary.verification_status,
            verification_note=source.note,
        ),
        eligibility=BlueprintEligibility(
            outcome=evaluation.outcome,
            outcome_label=evaluation.outcome_label,
            explanation=evaluation.explanation,
            satisfied=by_result("PASS"),
            failed=by_result("FAIL"),
            unknown=by_result("UNKNOWN"),
            needs_verification=[c for c in evaluation.conditions if c.verification == "NEEDS_VERIFICATION"],
            questions=evaluation.follow_up_questions,
        ),
        documents=BlueprintDocuments(
            items=[
                BlueprintDocument(
                    document_id=i.document_id,
                    label=i.label,
                    status=i.status,
                    required=i.required_for_scheme,
                    issued_by=i.issued_by,
                    how_to_get=i.preparation_tip,
                    depends_on=[labels.get(d, d) for d in i.depends_on],
                )
                for i in relevant
            ],
            ready_count=report.document_intelligence.ready_count,
            total_required=report.document_intelligence.total_required,
            note=scheme.get("document_notes"),
        ),
        workflow=[
            BlueprintStep(order=n, kind=kind, title=title, detail=detail)  # type: ignore[arg-type]
            for n, (kind, title, detail) in enumerate(workflow, start=1)
        ],
        access=BlueprintAccess(
            portal=portal,
            guideline_url=source.guideline_url,
            helpline=source.helpline,
            deadline_status=report.deadline.status,
            deadline_date=report.deadline.verified_deadline_date,
            deadline_note=report.deadline.deadline_note,
        ),
        readiness=BlueprintReadiness(
            score=report.readiness_score,
            stage_label=report.readiness_stage_label,
            components=report.score_components,
            note=copy["score_note"],
        ),
        action_plan=[BlueprintAction(order=n, **a) for n, a in enumerate(actions, start=1)],
        disclaimer=DISCLAIMER[locale],
    )
