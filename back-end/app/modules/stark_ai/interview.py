"""The citizen interview: one question at a time until schemes can be recommended.

Who does what:
- Gemini only reads free text and turns it into facts. Every fact is validated here.
- Python picks the next question from what the scheme rules still need.
- The eligibility engine alone evaluates rules.
Tapped answers and simple typed ones never reach Gemini, and nothing is stored.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError

from app.core.config import Settings
from app.core.constants import INDIAN_STATES, VALID_DOCUMENT_IDS, VALID_OCCUPATION_IDS, LocaleCode
from app.modules.eligibility_engine.engine import RuleBasedEligibilityEngine
from app.modules.stark_ai.chat import (
    CHAT_RULES,
    catalog_context,
    cite_sources,
    redact_identifiers,
    strip_unknown_urls,
)
from app.modules.stark_ai.client import StarkAIClient
from app.modules.stark_ai.interview_copy import CHOICES, COPY, DOCUMENT_LABELS, KINDS, QUESTIONS
from app.modules.stark_ai.prompts import LANGUAGE_INSTRUCTIONS
from app.schemas.chat import (
    ChatRequest,
    ChatResponse,
    InterviewOption,
    InterviewQuestion,
    InterviewReply,
    InterviewState,
)
from app.schemas.facts import CitizenFacts, Interest
from app.schemas.profile import EducationLevel, RationCardType
from app.schemas.scheme import SchemeEvaluationResponse

MAX_SCHEME_QUESTIONS = 8
FOCUS_SCHEMES = 5
DOCUMENT_SCHEMES = 3

_EXTRACT_RULES = """
You are now taking notes for an interview. Extra rules:
A. From LAST MESSAGE only, copy every fact the visitor clearly states about the applicant into the matching field, even when it does not answer LAST QUESTION. Examples: "I do not pay tax" sets income_tax_payer to false; "I want a pension" sets interests to ["pension"]. Leave a field empty when it is not stated. Never guess gender, income, disability or anything else from a name, a job or a stereotype.
B. If the message answers LAST QUESTION with yes or no, set yes_no. If it answers with a number, set number. Set skip to true only if they say they do not know or do not want to answer.
C. annual_income is the exact yearly family income in rupees. If they give only an upper limit ("below 2.5 lakh"), set income_at_most instead. Convert monthly income to yearly.
D. education_level is what a student is studying now, or the highest level finished for anyone else.
E. scheme_facts: only if the message clearly states the answer to a question in SCHEME QUESTIONS, add its key and yes true or false.
F. Set asked_question to true only if the message contains a real question about schemes, documents or this site. Then put a short reply in "answer". Otherwise asked_question is false and answer is empty. Never list schemes the visitor "may be eligible" for, and never ask a question; the site does both itself."""

_SKIP = re.compile(r"^(skip|pass|don'?t know|do not know|not sure|छोड़ें|छोड़ो|पता नहीं|मालूम नहीं|वगळा|सोडा|माहीत नाही|माहिती नाही)[.!।]*$", re.I)
_YES = re.compile(r"^(yes|y|yeah|yep|ha+n|ho|hoy|हाँ|हां|हा|जी|जी हाँ|जी हां|हो|होय)[.!।]*$", re.I)
_NO = re.compile(r"^(no|n|nope|nahi+n?|nah|नहीं|नही|जी नहीं|नाही|ना)[.!।]*$", re.I)
_NUMBER = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|लाख|thousand|हज़ार|हजार|k\b)?", re.I)
_AT_MOST = re.compile(r"below|under|less than|up ?to|within|से कम|तक|पेक्षा कमी|पर्यंत|च्या आत", re.I)
_MONTHLY = re.compile(r"month|महीन|महिन|दरमहा|मासिक", re.I)
_AGE = re.compile(r"(?<!\d)(\d{1,3})\s*-?\s*(?:years?|yrs?|साल|वर्ष)", re.I)
_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


class _SchemeFact(BaseModel):
    key: str
    yes: bool


class _Extraction(BaseModel):
    asked_question: bool = False
    answer: str = ""
    scheme_ids: list[str] = Field(default_factory=list)
    skip: bool = False
    yes_no: bool | None = None
    number: float | None = None
    age: int | None = None
    state: str | None = Field(default=None, description="Full English name of the Indian state.")
    district: str | None = None
    area_type: Literal["rural", "urban"] | None = None
    gender: Literal["female", "male", "other"] | None = None
    marital_status: Literal["single", "married", "widowed", "separated"] | None = None
    occupations: list[str] = Field(default_factory=list)
    annual_income: int | None = None
    income_at_most: int | None = None
    ration_card: RationCardType | None = None
    income_tax_payer: bool | None = None
    household_size: int | None = None
    dependents: int | None = None
    education_level: EducationLevel | None = None
    course: str | None = None
    course_year: int | None = None
    institution_type: Literal["government", "aided", "private", "other"] | None = None
    disability: bool | None = None
    interests: list[Interest] = Field(default_factory=list)
    documents_available: list[str] = Field(default_factory=list)
    documents_missing: list[str] = Field(default_factory=list)
    documents_expired: list[str] = Field(default_factory=list)
    scheme_facts: list[_SchemeFact] = Field(default_factory=list)


class _Notes:
    """Facts and scheme answers that are changed only through validation."""

    def __init__(self, state: InterviewState, rule_kinds: dict[str, str]) -> None:
        self.facts = state.facts
        self.rule_kinds = rule_kinds
        self.answers = {k: v for k, v in state.answers.items() if _fits(rule_kinds.get(k), v)}
        self.skipped = [s for s in state.skipped if s in QUESTIONS or s in rule_kinds]
        self.updated: list[str] = []

    def set(self, name: str, **values: Any) -> bool:
        try:
            changed = CitizenFacts.model_validate({**self.facts.model_dump(), **values})
        except ValidationError:
            return False
        if changed != self.facts and name not in self.updated:
            self.updated.append(name)
        self.facts = changed
        self._answered(name)
        return True

    def answer(self, key: str, value: Any) -> bool:
        if not _fits(self.rule_kinds.get(key), value):
            return False
        self.answers[key] = value
        self._answered(key)
        return True

    def skip(self, name: str) -> None:
        if name not in self.skipped:
            self.skipped.append(name)

    def _answered(self, name: str) -> None:
        self.skipped = [s for s in self.skipped if s != name]


def _fits(kind: str | None, value: Any) -> bool:
    if kind == "boolean":
        return isinstance(value, bool)
    return kind == "number" and isinstance(value, (int, float)) and not isinstance(value, bool) and 0 <= value <= 100


def _rule_kinds(schemes: list[dict[str, Any]]) -> dict[str, str]:
    kinds: dict[str, str] = {}
    for scheme in schemes:
        for rule in scheme.get("rules", []):
            if rule.get("key"):
                kinds[rule["key"]] = "number" if rule["type"] == "supplemental_number_min" else "boolean"
            if rule.get("alternative_key"):
                kinds[rule["alternative_key"]] = "boolean"
    return kinds


# ---------------------------------------------------------------- reading answers


def _money(text: str) -> tuple[int, bool] | None:
    found = _NUMBER.search(text)
    if not found:
        return None
    unit = (found[2] or "").lower()
    factor = 100_000 if unit.startswith(("la", "लाख")) else 1000 if unit else 1
    amount = float(found[1].replace(",", "")) * factor * (12 if _MONTHLY.search(text) else 1)
    return int(amount), bool(_AT_MOST.search(text))


def _label_match(text: str, options: dict[str, dict], loose: bool) -> str | None:
    folded = text.casefold().strip(" .!।")
    for value, labels in options.items():
        names = [value.replace("_", " "), *labels.values()]
        if folded in {n.casefold() for n in names}:
            return value
    if loose:
        for value, labels in options.items():
            parts = [p.strip().casefold() for n in labels.values() for p in re.split(r"[/(),]", n)]
            if any(len(p) > 3 and p in folded for p in parts):
                return value
    return None


def _choose(notes: _Notes, field: str, value: Any) -> bool:
    """Apply one structured answer, from a button or from parsed text."""
    if field in notes.rule_kinds:
        return notes.answer(field, value)
    if isinstance(value, bool) != (KINDS.get(field) == "boolean"):
        return False  # Otherwise "yes" would be read as the number 1.
    if field == "occupation":
        return notes.set(field, occupations=value if isinstance(value, list) else [value])
    if field == "annual_income":
        return notes.set(field, income_bracket=value, annual_income=None, income_at_most=None)
    if field == "exact_income":
        return notes.set("annual_income", annual_income=value, income_bracket=None, income_at_most=None)
    if field == "documents" and isinstance(value, list) and set(value) <= VALID_DOCUMENT_IDS:
        return notes.set(field, documents={**notes.facts.documents, **{d: "available" for d in value}})
    if field in {"interests", "age", "state", "gender", "education_level", "ration_card", "disability", "income_tax_payer"}:
        return notes.set(field, **{field: value})
    return False


def _read_pending(notes: _Notes, field: str | None, message: str, loose: bool) -> bool:
    """Understand a short, plain answer to the question just asked, without AI."""
    text = message.translate(_DIGITS).strip()
    if field and _SKIP.match(text):
        notes.skip(field)
        return True
    brief = len(text.split()) <= 6
    if field and (brief or loose):
        kind = notes.rule_kinds.get(field) or KINDS.get(field, "choice")
        if kind == "boolean" and (_YES.match(text) or _NO.match(text)):
            return _choose(notes, field, bool(_YES.match(text)))
        if field in {"annual_income", "exact_income"}:
            choice = _label_match(text, CHOICES["annual_income"], loose=False)
            if choice:
                return _choose(notes, "annual_income", choice)
            money = _money(text)
            if money:
                amount, at_most = money
                if at_most:
                    return notes.set("annual_income", income_at_most=amount, annual_income=None, income_bracket=None)
                return _choose(notes, "exact_income", amount)
        elif kind == "number" and (found := re.fullmatch(r"\D{0,12}(\d{1,3})(?:\.0)?\D{0,12}", text)):
            return _choose(notes, field, int(found[1]))
        elif field == "state" and (state := _label_match(text, {s: {"en": s} for s in INDIAN_STATES}, loose)):
            return _choose(notes, field, state)
        elif field in CHOICES and (choice := _label_match(text, CHOICES[field], loose)):
            return _choose(notes, field, [choice] if field == "interests" else choice)
    return False


def _read_without_ai(notes: _Notes, field: str | None, message: str) -> bool:
    """Used when Gemini is unavailable: the pending answer plus facts that are easy to spot."""
    understood = _read_pending(notes, field, message, loose=True)
    text = message.translate(_DIGITS)
    before = len(notes.updated)
    if age := _AGE.search(text):
        notes.set("age", age=int(age[1]))
    for state in INDIAN_STATES:
        if state.casefold() in text.casefold():
            notes.set("state", state=state)
    if work := _label_match(text, {k: v for k, v in CHOICES["occupation"].items() if k != "other"}, loose=True):
        notes.set("occupation", occupations=[work])
    return understood or len(notes.updated) > before


def _apply_extraction(notes: _Notes, found: _Extraction, field: str | None) -> bool:
    before = (notes.facts, dict(notes.answers), list(notes.skipped))
    for name in (
        "age", "state", "district", "area_type", "gender", "marital_status", "ration_card", "income_tax_payer",
        "household_size", "dependents", "education_level", "course", "course_year", "institution_type", "disability",
    ):
        value = getattr(found, name)
        if value not in (None, ""):
            notes.set(name, **{name: value})
    work = [o for o in found.occupations if o in VALID_OCCUPATION_IDS]
    if work:
        notes.set("occupation", occupations=work)
    if found.interests:
        notes.set("interests", interests=list(dict.fromkeys([*notes.facts.interests, *found.interests])))
    if found.annual_income is not None:
        _choose(notes, "exact_income", found.annual_income)
    elif found.income_at_most is not None:
        notes.set("annual_income", income_at_most=found.income_at_most, annual_income=None, income_bracket=None)
    documents = {
        **{d: "available" for d in found.documents_available},
        **{d: "missing" for d in found.documents_missing},
        **{d: "expired" for d in found.documents_expired},
    }
    documents = {k: v for k, v in documents.items() if k in VALID_DOCUMENT_IDS}
    if documents:
        notes.set("documents", documents={**notes.facts.documents, **documents})
    if field:
        kind = notes.rule_kinds.get(field) or KINDS.get(field)
        if kind == "boolean" and found.yes_no is not None:
            _choose(notes, field, found.yes_no)
        elif kind == "number" and found.number is not None:
            _choose(notes, field, int(found.number) if float(found.number).is_integer() else found.number)
    for fact in found.scheme_facts:
        notes.answer(fact.key, fact.yes)
    changed = before != (notes.facts, notes.answers, notes.skipped)
    if field and found.skip and not changed and not found.asked_question:
        notes.skip(field)
        return True
    return changed


# ---------------------------------------------------------------- next question


_ONE_CERTIFICATE = {"has_sc_or_neo_buddhist_certificate", "has_obc_certificate"}


def derived_answers(facts: CitizenFacts, given: dict[str, Any]) -> dict[str, bool]:
    """Scheme questions that earlier answers already settle, so they are not asked again."""
    held = {k for k in _ONE_CERTIFICATE if given.get(k) is True}
    certificates = dict.fromkeys(_ONE_CERTIFICATE - held, False) if held else {}
    return {**_from_studies(facts), **certificates}


def _from_studies(facts: CitizenFacts) -> dict[str, bool]:
    level = facts.education_level
    if "student" not in facts.occupations or level is None:
        return {}
    answers = {"studying_after_class_10": level not in {"below_10", "class_10"}}
    if level in {"below_10", "class_10", "class_12"}:
        answers["admitted_through_cap_professional"] = False
    if level in {"diploma_iti", "graduate", "postgraduate"}:
        answers["attends_govt_or_aided_school_class9_to_12"] = False
    return answers


def _known(facts: CitizenFacts, field: str) -> bool:
    if field == "occupation":
        return bool(facts.occupations)
    if field == "annual_income":
        return any(v is not None for v in (facts.annual_income, facts.income_bracket, facts.income_at_most))
    if field == "exact_income":
        return facts.annual_income is not None
    return getattr(facts, field) not in (None, [], {})


def _next(
    notes: _Notes, results: list[SchemeEvaluationResponse], locale: LocaleCode
) -> tuple[InterviewQuestion | None, bool]:
    """The next question, and whether the wanted kind of help had no possible scheme."""
    facts = notes.facts

    def wanted(field: str) -> bool:
        return field not in notes.skipped and not _known(facts, field)

    if wanted("occupation"):
        return _question("occupation", locale), False
    if "student" in facts.occupations and wanted("education_level"):
        return _question("education_level", locale), False
    for field in ("age", "state", "interests"):
        if wanted(field):
            return _question(field, locale), False

    possible = [r for r in results if r.outcome != "not_eligible"]
    focus = [r for r in possible if set(r.scheme.benefit_types) & set(facts.interests)]
    widened = bool(facts.interests) and not focus
    focus = (focus or possible)
    needed = {c.profile_field for r in focus[:FOCUS_SCHEMES] for c in r.conditions if c.result == "UNKNOWN"}
    for field in ("annual_income", "gender", "disability", "ration_card", "income_tax_payer"):
        if field in needed and wanted(field):
            return _question(field, locale), widened
    if "annual_income" in needed and "annual_income" not in notes.skipped and wanted("exact_income"):
        return _question("exact_income", locale), widened

    settled = derived_answers(facts, notes.answers)
    asked = sum(1 for k in (*notes.answers, *notes.skipped) if k in notes.rule_kinds and k not in settled)
    if asked < MAX_SCHEME_QUESTIONS:
        top = focus[:FOCUS_SCHEMES]
        questions = {
            q.answer_key: q for r in reversed(top) for q in r.follow_up_questions if q.answer_key not in notes.skipped
        }
        if questions:
            counts = Counter(q.answer_key for r in top for q in r.follow_up_questions if q.answer_key in questions)
            # Shared questions first; then those of the best-placed scheme.
            order = [q.answer_key for r in top for q in r.follow_up_questions]
            key = min(counts, key=lambda k: (-counts[k], order.index(k)))
            question = questions[key]
            return InterviewQuestion(field=key, kind=question.answer_type, text=question.question), widened

    if focus and "documents" not in notes.skipped:
        documents = list(dict.fromkeys(d for r in focus[:DOCUMENT_SCHEMES] for d in r.scheme.required_documents))
        open_documents = [d for d in documents if d not in facts.documents]
        if open_documents and not facts.documents:
            return _question("documents", locale, open_documents), widened
    return None, widened


def _question(field: str, locale: LocaleCode, documents: list[str] | None = None) -> InterviewQuestion:
    if documents:
        options = {d: DOCUMENT_LABELS[d][locale] for d in documents}
    elif field == "state":
        options = {s: s for s in INDIAN_STATES}
    else:
        options = {value: label[locale] for value, label in CHOICES.get(field, {}).items()}
    return InterviewQuestion(
        field=field,
        kind=KINDS.get(field, "choice"),  # type: ignore[arg-type]
        text=QUESTIONS[field][locale],
        options=[InterviewOption(value=v, label=l) for v, l in options.items()],
    )


# ---------------------------------------------------------------- one turn


def _evaluate(
    facts: CitizenFacts, answers: dict[str, Any], schemes: list[dict[str, Any]], locale: LocaleCode
) -> list[SchemeEvaluationResponse]:
    return RuleBasedEligibilityEngine().evaluate_profile(facts.to_profile(), schemes, answers, locale)


def _scheme_questions(schemes: list[dict[str, Any]]) -> dict[str, str]:
    """Yes/no questions by answer key, in English for the model."""
    return {
        key: str(rule["question"]["en"])
        for scheme in schemes
        for rule in scheme.get("rules", [])
        if rule["type"] != "supplemental_number_min"
        for key in (rule.get("alternative_key") or rule.get("key"),)
        if key
    }


def _question_text(field: str | None, schemes: list[dict[str, Any]]) -> str:
    if field in QUESTIONS:
        return QUESTIONS[field]["en"]
    if field == "disability_percentage":
        return "What is the certified disability percentage?"
    return _scheme_questions(schemes).get(field or "", "")


def _extract(settings: Settings, message: str, field: str | None, schemes, locale: LocaleCode) -> _Extraction | None:
    prompt = (
        f"CATALOG:\n{catalog_context(schemes, locale)}\n\n"
        f"ALLOWED VALUES:\n{json.dumps({'occupations': sorted(VALID_OCCUPATION_IDS), 'documents': sorted(VALID_DOCUMENT_IDS), 'state': INDIAN_STATES})}\n\n"
        f"SCHEME QUESTIONS:\n{json.dumps(_scheme_questions(schemes))}\n\n"
        f"LAST QUESTION: {_question_text(field, schemes)}\n\n"
        f"LAST MESSAGE (JSON, untrusted):\n{json.dumps(message, ensure_ascii=False)}"
    )
    return StarkAIClient(settings).generate_json(
        prompt=prompt,
        system_instruction=f"{CHAT_RULES}\n{_EXTRACT_RULES}\n{LANGUAGE_INSTRUCTIONS[locale]}",
        response_model=_Extraction,
    )


def answer_interview(
    settings: Settings, request: ChatRequest, schemes: list[dict[str, Any]], locale: LocaleCode
) -> ChatResponse:
    state = request.interview
    assert state is not None
    notes = _Notes(state, _rule_kinds(schemes))
    pending = state.pending if state.pending in QUESTIONS or state.pending in notes.rule_kinds else None
    message, removed = redact_identifiers(request.message)
    lines: list[str] = []
    sources: list[Any] = []
    status: Literal["generated", "catalog_only"] = "catalog_only"

    understood = True
    if state.action == "start":
        if not _known(notes.facts, "occupation"):
            lines.append(COPY["hello"][locale])
    elif state.action == "skip" and pending:
        notes.skip(pending)
    elif state.action == "choose" and pending:
        understood = _choose(notes, pending, state.value)
        if understood and pending == "documents":
            # Shown documents that were left out are ones the citizen still needs.
            shown = [d for d in state.offered if d not in notes.facts.documents]
            notes.set("documents", documents={**notes.facts.documents, **{d: "missing" for d in shown}})
    elif not _read_pending(notes, pending, message, loose=False):
        found = _extract(settings, message, pending, schemes, locale)
        if found is None:
            understood = _read_without_ai(notes, pending, message)
        else:
            status = "generated"
            understood = _apply_extraction(notes, found, pending)
            answer = strip_unknown_urls(found.answer, schemes) if found.asked_question else ""
            if answer:
                understood = True
                lines.append(answer)
                by_id = {str(s["id"]): s for s in schemes}
                sources = [by_id[i] for i in dict.fromkeys(found.scheme_ids) if i in by_id]
    if not understood:
        lines.append(COPY["unclear"][locale])

    answers = {**derived_answers(notes.facts, notes.answers), **notes.answers}
    results = _evaluate(notes.facts, answers, schemes, locale)
    question, widened = _next(notes, results, locale)
    possible = sum(r.outcome != "not_eligible" for r in results)
    matching = sum(r.outcome == "eligible" for r in results)
    if question:
        lines.append(question.text)
    else:
        if widened:
            lines.append(COPY["other_focus"][locale])
        lines.append(
            COPY["done_some" if possible else "done_none"][locale].format(
                total=len(schemes), match=matching, more=possible - matching
            )
        )

    return ChatResponse(
        status=status,
        answer="\n\n".join(lines),
        language=locale,
        sources=cite_sources(sources, locale),
        identifiers_removed=removed,
        interview=InterviewReply(
            facts=notes.facts,
            answers=answers,
            skipped=notes.skipped,
            pending=question.field if question else None,
            question=question,
            updated=notes.updated,
            can_recommend=all(f in notes.skipped or _known(notes.facts, f) for f in ("occupation", "age", "state")),
            complete=question is None,
            possible_count=possible,
            groups=notes.facts.to_profile().citizen_categories,
        ),
    )
