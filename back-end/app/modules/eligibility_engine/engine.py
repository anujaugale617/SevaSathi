"""Deterministic Python Rule-Based Eligibility Engine (Phase 2).

Key guarantees:
- Evaluates every condition strictly as PASS, FAIL, or UNKNOWN.
- Missing or conflicting information NEVER counts automatically as PASS or FAIL.
- Outcome rules:
    * Any mandatory FAIL -> not_eligible ("Not Eligible")
    * Zero FAIL and zero UNKNOWN -> eligible ("Eligible")
    * Zero FAIL and >= 1 UNKNOWN -> more_info_required ("More Information Required")
- Zero AI override: pure deterministic Python evaluation.
"""

from __future__ import annotations

from typing import Any

from app.core.constants import LocaleCode
from app.schemas.profile import UniversalCitizenProfileInput
from app.schemas.scheme import (
    ConditionEvaluation,
    DocumentReadinessBreakdown,
    EligibilityOutcome,
    FollowUpQuestion,
    SchemeEvaluationResponse,
    SchemeSourceInfo,
    SchemeSummary,
)

# Income bracket ranges for conflict detection and upper-bound checks
_BRACKET_BOUNDS: dict[str, tuple[int, int | None]] = {
    "under_100k": (0, 100_000),
    "100k_to_250k": (100_000, 250_000),
    "250k_to_500k": (250_000, 500_000),
    "500k_to_800k": (500_000, 800_000),
    "above_800k": (800_001, None),
}

_OUTCOME_LABELS: dict[EligibilityOutcome, dict[LocaleCode, str]] = {
    "eligible": {
        "en": "Eligible",
        "mr": "पात्र",
        "hi": "पात्र",
    },
    "not_eligible": {
        "en": "Not Eligible",
        "mr": "अपात्र",
        "hi": "अपात्र",
    },
    "more_info_required": {
        "en": "More Information Required",
        "mr": "अधिक माहिती आवश्यक",
        "hi": "अधिक जानकारी आवश्यक",
    },
}


def detect_profile_conflicts(profile: UniversalCitizenProfileInput) -> list[str]:
    """Detect logical conflicts inside a citizen profile without guessing intent."""
    conflicts: list[str] = []
    age = profile.age

    if age is not None:
        if age < 18 and "senior_citizens" in profile.citizen_categories:
            conflicts.append(
                "Age conflict: profile age is under 18, but 'Senior Citizens' category is selected."
            )
        if age >= 60 and "children_adolescents" in profile.citizen_categories:
            conflicts.append(
                "Age conflict: profile age is 60 or above, but 'Children and Adolescents' category is selected."
            )

    # BPL vs ration card conflict
    if profile.income.ration_card_type in {"bpl", "aay"} and not profile.income.has_bpl_status:
        conflicts.append(
            "BPL conflict: ration card is marked BPL/AAY, while BPL status checkbox is unchecked."
        )
    if profile.income.ration_card_type == "apl" and profile.income.has_bpl_status:
        conflicts.append(
            "BPL conflict: ration card is marked APL, while BPL status checkbox is checked."
        )

    # Exact income vs income bracket conflict
    inc = profile.income.annual_household_income_inr
    brk = profile.income.income_bracket
    if inc is not None and brk in _BRACKET_BOUNDS:
        lo, hi = _BRACKET_BOUNDS[brk]
        if inc < lo or (hi is not None and inc > hi):
            conflicts.append(
                f"Income conflict: entered annual income (Rs. {inc:,}) does not match selected bracket '{brk}'."
            )

    # High income vs BPL conflict
    if inc is not None and inc > 500_000 and profile.income.has_bpl_status:
        conflicts.append(
            "Income/BPL conflict: annual income exceeds Rs. 5,00,000 while BPL status is marked true."
        )

    return conflicts


def _to_scheme_summary(raw: dict[str, Any]) -> SchemeSummary:
    return SchemeSummary(
        id=str(raw["id"]),
        short_name=str(raw["short_name"]),
        name=raw["name"],
        ministry=str(raw["ministry"]),
        department=str(raw["department"]),
        jurisdiction=str(raw["jurisdiction"]),
        level=str(raw.get("level", "central")),
        citizen_categories=list(raw.get("citizen_categories", [])),
        target_occupations=list(raw.get("target_occupations", [])),
        benefits=raw["benefits"],
        required_documents=list(raw.get("required_documents", [])),
        official_application_url=str(raw["official_application_url"]),
        source=SchemeSourceInfo(**raw["source"]),
        effective_date=raw.get("effective_date"),
        effective_date_note=raw.get("effective_date_note"),
        last_verified_date=str(raw["last_verified_date"]),
        verification_status=str(raw["verification_status"]),
        deadline_note=raw.get("deadline_note"),
    )


def _check_documents(
    profile: UniversalCitizenProfileInput, required_ids: list[str]
) -> DocumentReadinessBreakdown:
    status_map = {d.document_id: d.status for d in profile.documents}
    available, missing, expired, mismatch, not_declared = [], [], [], [], []
    for doc_id in required_ids:
        st = status_map.get(doc_id)
        if st == "available":
            available.append(doc_id)
        elif st == "missing":
            missing.append(doc_id)
        elif st == "expired":
            expired.append(doc_id)
        elif st == "mismatch":
            mismatch.append(doc_id)
        else:
            not_declared.append(doc_id)
    return DocumentReadinessBreakdown(
        required=required_ids,
        available=available,
        missing=missing,
        expired=expired,
        mismatch=mismatch,
        not_declared=not_declared,
    )


def _localized_text(val: Any, locale: LocaleCode) -> str:
    if isinstance(val, dict):
        return str(val.get(locale) or val.get("en") or "")
    return str(val or "")


def _evaluate_rule(
    rule: dict[str, Any],
    profile: UniversalCitizenProfileInput,
    supplemental: dict[str, Any],
    conflicts: list[str],
    locale: LocaleCode,
) -> ConditionEvaluation:
    rule_id = str(rule["id"])
    rtype = str(rule["type"])
    label = str(rule.get("label", rule_id))
    mandatory = bool(rule.get("mandatory", True))

    has_income_conflict = any("Income conflict:" in c for c in conflicts)
    has_bpl_conflict = any("BPL conflict:" in c or "Income/BPL conflict:" in c for c in conflicts)
    has_age_conflict = any("Age conflict:" in c for c in conflicts)

    # 1. Citizen category match
    if rtype == "category_any":
        allowed = list(rule.get("values", []))
        matched = [c for c in profile.citizen_categories if c in allowed]
        if matched:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected=f"Any of: {', '.join(allowed)}",
                actual=", ".join(matched),
                explanation=f"Your profile includes matching citizen category: {', '.join(matched)}.",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected=f"Any of: {', '.join(allowed)}",
            actual=", ".join(profile.citizen_categories) or "None",
            explanation="Your selected citizen categories do not include the target group for this scheme.",
        )

    # 2. Occupation match
    if rtype == "occupation_any":
        allowed = list(rule.get("values", []))
        matched = [o for o in profile.occupations if o in allowed]
        if matched:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected=f"Any of: {', '.join(allowed)}",
                actual=", ".join(matched),
                explanation=f"Your occupation matches the required work group ({', '.join(matched)}).",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected=f"Any of: {', '.join(allowed)}",
            actual=", ".join(profile.occupations) or "None",
            explanation="None of your selected occupations match this scheme's target occupation.",
        )

    # 3. Minimum age
    if rtype == "age_min":
        min_age = int(rule["value"])
        if profile.age is None:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f">= {min_age} years",
                actual="Not provided",
                explanation="Age or date of birth is missing, so this age rule cannot be confirmed yet.",
                follow_up_question="Please provide your date of birth or exact age in years.",
            )
        if has_age_conflict:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f">= {min_age} years",
                actual=f"{profile.age} years (conflict flagged)",
                explanation="Profile has an age vs. citizen-category conflict. Confirm whose age applies before deciding eligibility.",
                follow_up_question="Please resolve the age vs. citizen-category conflict in your profile.",
            )
        if profile.age >= min_age:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected=f">= {min_age} years",
                actual=f"{profile.age} years",
                explanation=f"Age {profile.age} meets the minimum requirement of {min_age} years.",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected=f">= {min_age} years",
            actual=f"{profile.age} years",
            explanation=f"Age {profile.age} is below the minimum requirement of {min_age} years.",
        )

    # 4. Age range (inclusive)
    if rtype == "age_range":
        min_age = int(rule["min"])
        max_age = int(rule["max"])
        if profile.age is None:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f"{min_age}–{max_age} years",
                actual="Not provided",
                explanation="Age or date of birth is missing, so this age band cannot be checked.",
                follow_up_question="Please provide your exact age or date of birth.",
            )
        if has_age_conflict:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f"{min_age}–{max_age} years",
                actual=f"{profile.age} years (conflict flagged)",
                explanation="Profile age conflicts with the selected citizen category; confirm exact applicant age.",
                follow_up_question="Confirm whether the age entered belongs to the applicant.",
            )
        if min_age <= profile.age <= max_age:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected=f"{min_age}–{max_age} years",
                actual=f"{profile.age} years",
                explanation=f"Age {profile.age} is within the eligible range ({min_age} to {max_age} years).",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected=f"{min_age}–{max_age} years",
            actual=f"{profile.age} years",
            explanation=f"Age {profile.age} is outside the required range of {min_age} to {max_age} years.",
        )

    # 5. Annual income maximum
    if rtype == "income_max":
        max_inc = int(rule["value"])
        exact = profile.income.annual_household_income_inr
        brk = profile.income.income_bracket

        if has_income_conflict:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f"<= Rs. {max_inc:,}/year",
                actual=f"Conflicting income entries ({exact} vs {brk})",
                explanation="Your exact income and income bracket disagree, so this limit cannot be decided safely.",
                follow_up_question="Please confirm your exact annual household income in INR so it matches the selected range.",
            )

        if exact is not None:
            if exact <= max_inc:
                return ConditionEvaluation(
                    rule_id=rule_id,
                    label=label,
                    result="PASS",
                    mandatory=mandatory,
                    expected=f"<= Rs. {max_inc:,}/year",
                    actual=f"Rs. {exact:,}/year",
                    explanation=f"Annual income Rs. {exact:,} is within the Rs. {max_inc:,} limit.",
                )
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="FAIL",
                mandatory=mandatory,
                expected=f"<= Rs. {max_inc:,}/year",
                actual=f"Rs. {exact:,}/year",
                explanation=f"Annual income Rs. {exact:,} exceeds the Rs. {max_inc:,} limit.",
            )

        # Fallback to bracket bounds if exact income not entered
        if brk in _BRACKET_BOUNDS:
            lo, hi = _BRACKET_BOUNDS[brk]
            if hi is not None and hi <= max_inc:
                return ConditionEvaluation(
                    rule_id=rule_id,
                    label=label,
                    result="PASS",
                    mandatory=mandatory,
                    expected=f"<= Rs. {max_inc:,}/year",
                    actual=f"Bracket: {brk}",
                    explanation=f"Selected income bracket '{brk}' is fully within the Rs. {max_inc:,} limit.",
                )
            if lo > max_inc:
                return ConditionEvaluation(
                    rule_id=rule_id,
                    label=label,
                    result="FAIL",
                    mandatory=mandatory,
                    expected=f"<= Rs. {max_inc:,}/year",
                    actual=f"Bracket: {brk}",
                    explanation=f"Selected income bracket '{brk}' starts above the Rs. {max_inc:,} limit.",
                )
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f"<= Rs. {max_inc:,}/year",
                actual=f"Bracket: {brk} (straddles limit)",
                explanation=f"Income bracket '{brk}' crosses the Rs. {max_inc:,} cutoff. Enter exact annual income to confirm.",
                follow_up_question=f"Enter your exact annual household income (INR) to verify whether it is Rs. {max_inc:,} or less.",
            )

        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="UNKNOWN",
            mandatory=mandatory,
            expected=f"<= Rs. {max_inc:,}/year",
            actual="Not provided",
            explanation="Annual household income is missing.",
            follow_up_question="Provide annual household income in INR.",
        )

    # 6. Income tax payer flag
    if rtype == "income_tax_payer":
        expected = bool(rule["expected"])
        actual = bool(profile.income.is_income_tax_payer)
        if actual == expected:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected="Yes" if expected else "No",
                actual="Yes" if actual else "No",
                explanation="Your income-tax-payer status satisfies this condition.",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected="Yes" if expected else "No",
            actual="Yes" if actual else "No",
            explanation="Income tax payers are excluded under this scheme's published rules.",
        )

    # 7. BPL status (checks conflicts carefully!)
    if rtype == "bpl_status":
        expected = bool(rule["expected"])
        if has_bpl_conflict:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected="BPL household" if expected else "Non-BPL",
                actual=f"Conflicting (BPL flag={profile.income.has_bpl_status}, ration={profile.income.ration_card_type})",
                explanation="Your BPL checkbox and ration card/income details conflict. Please confirm official BPL list status.",
                follow_up_question="Confirm whether the household is officially listed as Below Poverty Line (BPL).",
            )
        if profile.income.ration_card_type == "unknown" and not profile.income.has_bpl_status:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected="BPL household" if expected else "Non-BPL",
                actual="Ration card unknown / BPL unchecked",
                explanation="Ration card type is marked 'unknown', so BPL status cannot be assumed as a failure.",
                follow_up_question="Does your household hold an official BPL / AAY card or BPL certificate?",
            )
        actual = bool(profile.income.has_bpl_status)
        if actual == expected:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected="BPL household" if expected else "Non-BPL",
                actual="BPL confirmed" if actual else "Non-BPL",
                explanation="Household BPL status meets this scheme requirement.",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected="BPL household" if expected else "Non-BPL",
            actual="BPL confirmed" if actual else "Non-BPL",
            explanation="This scheme requires a Below Poverty Line (BPL) household.",
        )

    # 8. Supplemental boolean fact
    if rtype == "supplemental_bool":
        key = str(rule["key"])
        expected = bool(rule["expected"])
        question = _localized_text(rule.get("question"), locale)
        val = supplemental.get(key)

        if val is None or not isinstance(val, bool):
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected="Yes" if expected else "No",
                actual="Not answered yet",
                explanation="This scheme-specific rule needs one quick answer before confirming eligibility.",
                follow_up_question=question,
                answer_key=key,
                answer_type="boolean",
            )
        if val == expected:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected="Yes" if expected else "No",
                actual="Yes" if val else "No",
                explanation="Your answer meets this published eligibility condition.",
                answer_key=key,
                answer_type="boolean",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected="Yes" if expected else "No",
            actual="Yes" if val else "No",
            explanation="Based on your answer, this mandatory scheme condition is not met.",
            answer_key=key,
            answer_type="boolean",
        )

    # 9. Supplemental numeric minimum (e.g., disability percentage)
    if rtype == "supplemental_number_min":
        key = str(rule["key"])
        min_val = float(rule["min"])
        question = _localized_text(rule.get("question"), locale)
        val = supplemental.get(key)

        if val is None or isinstance(val, bool) or not isinstance(val, (int, float)):
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected=f">= {int(min_val)}",
                actual="Not answered yet",
                explanation="Provide this certified value so the rule engine can evaluate it accurately.",
                follow_up_question=question,
                answer_key=key,
                answer_type="number",
            )
        if float(val) > 100 and "percentage" in key:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="UNKNOWN",
                mandatory=mandatory,
                expected="0–100%",
                actual=str(val),
                explanation="Percentage cannot exceed 100; please enter a valid certified percentage.",
                follow_up_question=question,
                answer_key=key,
                answer_type="number",
            )
        if float(val) >= min_val:
            return ConditionEvaluation(
                rule_id=rule_id,
                label=label,
                result="PASS",
                mandatory=mandatory,
                expected=f">= {int(min_val)}%",
                actual=f"{val:g}%",
                explanation=f"Certified value ({val:g}%) meets the {int(min_val)}% minimum requirement.",
                answer_key=key,
                answer_type="number",
            )
        return ConditionEvaluation(
            rule_id=rule_id,
            label=label,
            result="FAIL",
            mandatory=mandatory,
            expected=f">= {int(min_val)}%",
            actual=f"{val:g}%",
            explanation=f"Certified value ({val:g}%) is below the {int(min_val)}% requirement.",
            answer_key=key,
            answer_type="number",
        )

    # Fallback: unknown rule type is NEVER silently passed
    return ConditionEvaluation(
        rule_id=rule_id,
        label=label,
        result="UNKNOWN",
        mandatory=mandatory,
        expected="Verified rule evaluator",
        actual="Unsupported rule type",
        explanation=f"Rule type '{rtype}' requires manual verification on the official portal.",
    )


class RuleBasedEligibilityEngine:
    """Deterministic Python eligibility engine with strict PASS/FAIL/UNKNOWN semantics."""

    def evaluate_scheme(
        self,
        profile: UniversalCitizenProfileInput,
        scheme: dict[str, Any],
        supplemental_answers: dict[str, Any] | None = None,
        locale: LocaleCode = "en",
        conflicts: list[str] | None = None,
    ) -> SchemeEvaluationResponse:
        supplemental = supplemental_answers or {}
        profile_conflicts = conflicts if conflicts is not None else detect_profile_conflicts(profile)
        rules: list[dict[str, Any]] = list(scheme.get("rules", []))

        conditions = [
            _evaluate_rule(r, profile, supplemental, profile_conflicts, locale)
            for r in rules
        ]

        matched = sum(1 for c in conditions if c.result == "PASS")
        failed = sum(1 for c in conditions if c.result == "FAIL")
        unknown = sum(1 for c in conditions if c.result == "UNKNOWN")

        mandatory_failed = any(c.mandatory and c.result == "FAIL" for c in conditions)
        mandatory_unknown = any(c.mandatory and c.result == "UNKNOWN" for c in conditions)

        if mandatory_failed:
            outcome: EligibilityOutcome = "not_eligible"
        elif mandatory_unknown:
            outcome = "more_info_required"
        else:
            outcome = "eligible"

        # Targeted follow-ups only when NOT already disqualified
        follow_ups: list[FollowUpQuestion] = []
        if outcome != "not_eligible":
            for c in conditions:
                if c.result == "UNKNOWN" and c.answer_key and c.answer_type and c.follow_up_question:
                    follow_ups.append(
                        FollowUpQuestion(
                            answer_key=c.answer_key,
                            answer_type=c.answer_type,
                            question=c.follow_up_question,
                            scheme_ids=[str(scheme["id"])],
                        )
                    )

        summary = _to_scheme_summary(scheme)
        doc_breakdown = _check_documents(profile, summary.required_documents)

        return SchemeEvaluationResponse(
            scheme=summary,
            outcome=outcome,
            outcome_label=_OUTCOME_LABELS[outcome].get(locale, _OUTCOME_LABELS[outcome]["en"]),
            matched_count=matched,
            failed_count=failed,
            unknown_count=unknown,
            conditions=conditions,
            follow_up_questions=follow_ups,
            documents=doc_breakdown,
            conflicts=profile_conflicts,
            ai_override_allowed=False,
        )

    def evaluate_profile(
        self,
        profile: UniversalCitizenProfileInput,
        schemes: list[dict[str, Any]],
        supplemental_answers: dict[str, Any] | None = None,
        locale: LocaleCode = "en",
    ) -> list[SchemeEvaluationResponse]:
        conflicts = detect_profile_conflicts(profile)
        results = [
            self.evaluate_scheme(
                profile=profile,
                scheme=s,
                supplemental_answers=supplemental_answers,
                locale=locale,
                conflicts=conflicts,
            )
            for s in schemes
        ]
        # Order: Eligible first, then More Info Required, then Not Eligible
        rank = {"eligible": 0, "more_info_required": 1, "not_eligible": 2}
        results.sort(key=lambda r: (rank[r.outcome], -r.matched_count, r.scheme.short_name))
        return results
