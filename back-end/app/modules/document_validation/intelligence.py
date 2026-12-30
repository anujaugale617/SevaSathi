"""Document Intelligence Engine.

Provides:
- Dynamic checklist across common, occupation-specific, and scheme-specific docs.
- Document dependency DAG and topological preparation order.
- Name, DOB, and Address consistency checking across self-reported profile & doc evidence.
- Detection of missing, not_declared, expired, duplicate, inconsistent, and conflicting info.
- Corrective actions in EN/MR/HI and reviewable mismatch items.
- Provenance labeling: self_reported, document_supported, digitally_verified, unknown.
- Safe upload validation (MIME, extension, size, magic bytes, SHA-256 duplicate) with NO
  fake OCR and NO external verification claims.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import re
from datetime import date
from pathlib import Path
from typing import Any

from app.core.constants import DOCUMENT_TYPES, LocaleCode
from app.schemas.phase3 import (
    ChecklistCategory,
    ChecklistItem,
    ConsistencyIssue,
    DocumentDependencyNode,
    DocumentEvidenceEntry,
    DocumentIntelligenceReport,
    FieldProvenanceSummary,
    ProvenanceType,
    UploadValidationResponse,
)
from app.schemas.profile import UniversalCitizenProfileInput

_DOC_LABELS: dict[str, dict[str, str]] = {
    str(d["id"]): dict(d["label"]) for d in DOCUMENT_TYPES  # type: ignore[arg-type]
}

_COMMON_DOCS: tuple[str, ...] = ("identity_proof", "address_proof", "bank_passbook")

_OCCUPATION_DOCS: dict[str, tuple[str, ...]] = {
    "farmer": ("land_record",),
    "agricultural_worker": ("worker_registration",),
    "daily_wage_worker": ("worker_registration",),
    "construction_worker": ("worker_registration",),
    "domestic_worker": ("worker_registration",),
    "street_vendor": ("worker_registration",),
    "artisan_craftsperson": ("worker_registration",),
    "gig_delivery_worker": ("worker_registration",),
    "student": ("education_certificate",),
}

# Prerequisite dependency graph: doc_id -> list of prerequisite doc_ids
DOCUMENT_DEPENDENCIES: dict[str, tuple[str, ...]] = {
    "identity_proof": (),
    "age_or_birth_certificate": (),
    "address_proof": ("identity_proof",),
    "bank_passbook": ("identity_proof",),
    "ration_card": ("identity_proof", "address_proof"),
    "income_certificate": ("identity_proof", "address_proof"),
    "domicile_certificate": ("identity_proof", "address_proof", "age_or_birth_certificate"),
    "caste_certificate": ("identity_proof", "address_proof"),
    "land_record": ("identity_proof",),
    "education_certificate": ("identity_proof", "age_or_birth_certificate"),
    "worker_registration": ("identity_proof", "bank_passbook"),
    "disability_certificate": ("identity_proof", "age_or_birth_certificate"),
}

_ISSUED_BY: dict[str, dict[LocaleCode, str]] = {
    "identity_proof": {"en": "UIDAI for Aadhaar, or the Election Commission for a voter card", "hi": "आधार के लिए UIDAI, या मतदाता कार्ड के लिए चुनाव आयोग", "mr": "आधारसाठी UIDAI, किंवा मतदार कार्डासाठी निवडणूक आयोग"},
    "address_proof": {"en": "The office that issued the document you use, such as Aadhaar, voter card or an electricity bill", "hi": "जिस दस्तावेज़ का उपयोग करें उसे जारी करने वाला कार्यालय, जैसे आधार, मतदाता कार्ड या बिजली बिल", "mr": "तुम्ही वापरत असलेले कागदपत्र देणारे कार्यालय, जसे आधार, मतदार कार्ड किंवा वीज बिल"},
    "age_or_birth_certificate": {"en": "The municipal body or Gram Panchayat, or your school", "hi": "नगर निकाय या ग्राम पंचायत, या आपका स्कूल", "mr": "नगरपालिका किंवा ग्रामपंचायत, किंवा तुमची शाळा"},
    "income_certificate": {"en": "The Tehsildar or another authorised revenue officer", "hi": "तहसीलदार या अन्य अधिकृत राजस्व अधिकारी", "mr": "तहसीलदार किंवा इतर अधिकृत महसूल अधिकारी"},
    "ration_card": {"en": "The state Food and Civil Supplies Department", "hi": "राज्य का खाद्य एवं नागरिक आपूर्ति विभाग", "mr": "राज्याचा अन्न व नागरी पुरवठा विभाग"},
    "bank_passbook": {"en": "Your bank or post office", "hi": "आपका बैंक या डाकघर", "mr": "तुमची बँक किंवा पोस्ट ऑफिस"},
    "domicile_certificate": {"en": "The Tehsildar or another authorised revenue officer", "hi": "तहसीलदार या अन्य अधिकृत राजस्व अधिकारी", "mr": "तहसीलदार किंवा इतर अधिकृत महसूल अधिकारी"},
    "caste_certificate": {"en": "The Sub-Divisional Officer or another competent authority", "hi": "उप-विभागीय अधिकारी या अन्य सक्षम प्राधिकारी", "mr": "उपविभागीय अधिकारी किंवा इतर सक्षम प्राधिकारी"},
    "land_record": {"en": "The state revenue or land records office", "hi": "राज्य का राजस्व या भू-अभिलेख कार्यालय", "mr": "राज्याचे महसूल किंवा भूमी अभिलेख कार्यालय"},
    "education_certificate": {"en": "Your school, college or examination board", "hi": "आपका स्कूल, कॉलेज या परीक्षा बोर्ड", "mr": "तुमची शाळा, महाविद्यालय किंवा परीक्षा मंडळ"},
    "worker_registration": {"en": "The Labour Department, the e-Shram portal or your local body", "hi": "श्रम विभाग, ई-श्रम पोर्टल या स्थानीय निकाय", "mr": "कामगार विभाग, ई-श्रम पोर्टल किंवा स्थानिक स्वराज्य संस्था"},
    "disability_certificate": {"en": "A government hospital's medical authority, through the UDID system", "hi": "UDID प्रणाली के ज़रिए सरकारी अस्पताल का चिकित्सा प्राधिकरण", "mr": "UDID प्रणालीद्वारे सरकारी रुग्णालयाचे वैद्यकीय प्राधिकरण"},
}

_PREP_TIPS: dict[str, dict[LocaleCode, str]] = {
    "identity_proof": {
        "en": "Keep name, date of birth, and linked mobile number updated before applying for other certificates.",
        "mr": "इतर दाखले काढण्यापूर्वी ओळखपत्रावरील नाव, जन्मतारीख आणि लिंक मोबाईल क्रमांक अद्ययावत ठेवा.",
        "hi": "अन्य प्रमाण पत्र बनाने से पहले पहचान पत्र में नाम, जन्मतिथि और लिंक्ड मोबाइल नंबर अपडेट रखें।",
    },
    "address_proof": {
        "en": "Ensure district, village/city, and 6-digit pincode match your identity proof.",
        "mr": "जिल्हा, गाव/शहर आणि ६ अंकी पिनकोड ओळखपत्राशी जुळत असल्याची खात्री करा.",
        "hi": "सुनिश्चित करें कि जिला, गाँव/शहर और 6 अंकों का पिनकोड पहचान पत्र से मेल खाता है।",
    },
    "age_or_birth_certificate": {
        "en": "Use a birth certificate or school leaving certificate showing the exact same DOB.",
        "mr": "अचूक तीच जन्मतारीख असलेला जन्म दाखला किंवा शाळा सोडल्याचा दाखला वापरा.",
        "hi": "सटीक वही जन्मतिथि वाला जन्म प्रमाण पत्र या स्कूल छोड़ने का प्रमाण पत्र रखें।",
    },
    "income_certificate": {
        "en": "Obtain from local Tehsil / Aaple Sarkar / e-District office and confirm validity date has not expired.",
        "mr": "स्थानिक तहसील / आपले सरकार / ई-डिस्ट्रिक्ट केंद्रातून घ्या व वैधता तारीख तपासा.",
        "hi": "स्थानीय तहसील / ई-डिस्ट्रिक्ट से प्राप्त करें और वैधता तिथि समाप्त न हुई हो यह जाँचें।",
    },
    "ration_card": {
        "en": "Confirm all current family members are listed accurately and card category (BPL/APL/AAY) is clear.",
        "mr": "सर्व कुटुंब सदस्यांची नावे अचूक असल्याची व रेशन कार्ड प्रवर्ग स्पष्ट असल्याची खात्री करा.",
        "hi": "सभी परिवार सदस्यों के नाम सही हों और कार्ड श्रेणी (BPL/APL/AAY) स्पष्ट हो।",
    },
    "bank_passbook": {
        "en": "Verify account is active, KYC-complete, and Aadhaar-seeded for Direct Benefit Transfer (DBT).",
        "mr": "बँक खाते सुरू, KYC पूर्ण आणि DBT साठी आधार-लिंक असल्याची खात्री करा.",
        "hi": "सुनिश्चित करें कि बैंक खाता सक्रिय, KYC पूर्ण और DBT के लिए आधार-सीडेड है।",
    },
    "domicile_certificate": {
        "en": "Required mainly for state schemes; keep residence proof spanning required years ready.",
        "mr": "प्रामुख्याने राज्य योजनांसाठी आवश्यक; निवासाचे पुरावे सोबत ठेवा.",
        "hi": "मुख्यतः राज्य योजनाओं के लिए आवश्यक; निवास प्रमाण तैयार रखें।",
    },
    "caste_certificate": {
        "en": "Confirm issuing authority seal and matching family surname if claiming category benefits.",
        "mr": "प्रवर्ग लाभासाठी सक्षम अधिकाऱ्याची सही व आडनावाची अचूकता तपासा.",
        "hi": "श्रेणी लाभ के लिए सक्षम अधिकारी की मुहर और नाम की समानता जाँचें।",
    },
    "land_record": {
        "en": "Carry latest RoR / 7/12 / Khatauni extract (or valid lease agreement where permitted).",
        "mr": "अद्ययावत ७/१२ उतारा, खाते उतारा किंवा लागू असल्यास भाडेपट्टीचा करार सोबत ठेवा.",
        "hi": "नवीनतम खतौनी / 7-12 / RoR (या अनुमति होने पर वैध पट्टा अनुबंध) साथ रखें।",
    },
    "education_certificate": {
        "en": "Keep latest school/college ID and marksheet ready with matching student name and DOB.",
        "mr": "नाव आणि जन्मतारीख जुळणारे शाळा/महाविद्यालय ओळखपत्र व गुणपत्रक तयार ठेवा.",
        "hi": "समान नाम व जन्मतिथि वाला स्कूल/कॉलेज आईडी और अंकतालिका रखें।",
    },
    "worker_registration": {
        "en": "Register via e-Shram, Labour Board, or ULB Town Vending Committee as applicable.",
        "mr": "लागू असल्यास ई-श्रम, कामगार मंडळ किंवा नगरपालिका फेरीवाला समितीकडे नोंदणी करा.",
        "hi": "लागू होने पर ई-श्रम, श्रम बोर्ड या शहरी स्थानीय निकाय वेंडिंग समिति में पंजीकरण कराएँ।",
    },
    "disability_certificate": {
        "en": "Keep valid UDID card / medical board certificate showing certified disability percentage.",
        "mr": "प्रमाणित दिव्यांगत्वाची टक्केवारी दर्शवणारे वैध UDID कार्ड / प्रमाणपत्र ठेवा.",
        "hi": "प्रमाणित दिव्यांगता प्रतिशत दर्शाने वाला वैध UDID कार्ड / प्रमाण पत्र रखें।",
    },
}

_ALLOWED_EXTENSIONS = frozenset({".pdf", ".jpg", ".jpeg", ".png"})
_ALLOWED_MIME_TYPES = frozenset({"application/pdf", "image/jpeg", "image/png"})
_MAX_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB strict cap
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]")
_NORM_TEXT_RE = re.compile(r"[^a-z0-9]+")


def _normalize_text(value: str | None) -> str:
    if not value:
        return ""
    return _NORM_TEXT_RE.sub(" ", value.lower()).strip()


def _doc_label(doc_id: str, locale: LocaleCode) -> str:
    bundle = _DOC_LABELS.get(doc_id)
    if not bundle:
        return doc_id.replace("_", " ").title()
    return bundle.get(locale) or bundle.get("en") or doc_id


def _topological_order(doc_ids: list[str]) -> list[str]:
    """Order documents so prerequisites always precede dependent certificates."""
    doc_set = set(doc_ids)
    visited: set[str] = set()
    ordered: list[str] = []

    def visit(node: str) -> None:
        if node in visited or node not in doc_set:
            return
        visited.add(node)
        for dep in DOCUMENT_DEPENDENCIES.get(node, ()):
            if dep in doc_set:
                visit(dep)
        ordered.append(node)

    for item in doc_ids:
        visit(item)
    return ordered


def analyze_documents(
    profile: UniversalCitizenProfileInput,
    scheme: dict[str, Any] | None = None,
    evidence: list[DocumentEvidenceEntry] | None = None,
    locale: LocaleCode = "en",
) -> DocumentIntelligenceReport:
    """Build dynamic checklist, dependency map, consistency issues, and provenance summary."""
    today = date.today()
    ev_list = evidence or []

    # Map profile base document statuses
    profile_doc_status: dict[str, str] = {d.document_id: d.status for d in profile.documents}
    profile_doc_notes: dict[str, str | None] = {d.document_id: d.note for d in profile.documents}

    # Index evidence entries & detect duplicate document_ids / file hashes
    ev_by_doc: dict[str, list[DocumentEvidenceEntry]] = {}
    hash_to_docs: dict[str, list[str]] = {}
    for entry in ev_list:
        ev_by_doc.setdefault(entry.document_id, []).append(entry)
        if entry.file_hash_sha256:
            h = entry.file_hash_sha256.strip().lower()
            hash_to_docs.setdefault(h, []).append(entry.document_id)

    # Collect required docs grouped by category
    category_map: dict[str, ChecklistCategory] = {}
    scheme_docs: list[str] = list(scheme.get("required_documents", [])) if scheme else []
    for doc_id in _COMMON_DOCS:
        category_map.setdefault(doc_id, "common")
    for occ in profile.occupations:
        for doc_id in _OCCUPATION_DOCS.get(occ, ()):
            category_map.setdefault(doc_id, "occupation_specific")
    for doc_id in scheme_docs:
        category_map[doc_id] = "scheme_specific"
    for doc_id in profile_doc_status:
        category_map.setdefault(doc_id, "common")
    for doc_id in ev_by_doc:
        category_map.setdefault(doc_id, "scheme_specific")

    # Include direct prerequisites so dependency map is complete
    expanded = list(category_map.keys())
    for doc_id in list(expanded):
        for dep in DOCUMENT_DEPENDENCIES.get(doc_id, ()):
            if dep not in category_map:
                category_map[dep] = "common"
                expanded.append(dep)

    prep_order = _topological_order(list(category_map.keys()))
    order_index = {doc_id: idx + 1 for idx, doc_id in enumerate(prep_order)}

    # Build checklist & dependency map
    checklist: list[ChecklistItem] = []
    dependency_map: list[DocumentDependencyNode] = []
    issues: list[ConsistencyIssue] = []
    issue_seq = 1

    def add_issue(
        issue_type: str,
        severity: str,
        doc_ids: list[str],
        field: str,
        summary: str,
        details: str,
        action: str,
    ) -> None:
        nonlocal issue_seq
        issues.append(
            ConsistencyIssue(
                issue_id=f"iss_{issue_seq:03d}",
                issue_type=issue_type,  # type: ignore[arg-type]
                severity=severity,  # type: ignore[arg-type]
                document_ids=doc_ids,
                field=field,
                summary=summary,
                details=details,
                corrective_action=action,
            )
        )
        issue_seq += 1

    # Helper to determine effective status & provenance for each document
    def resolve_doc_state(doc_id: str) -> tuple[str, ProvenanceType]:
        entries = ev_by_doc.get(doc_id, [])
        if entries:
            primary = entries[0]
            eff_status = primary.status
            if primary.expiry_date and primary.expiry_date < today:
                eff_status = "expired"
            return eff_status, primary.provenance
        if doc_id in profile_doc_status:
            return profile_doc_status[doc_id], "self_reported"
        return "not_declared", "unknown"

    required_set = set(scheme_docs) if scheme else set(category_map.keys())
    ready_count = 0

    for doc_id in prep_order:
        status, provenance = resolve_doc_state(doc_id)
        deps = [d for d in DOCUMENT_DEPENDENCIES.get(doc_id, ()) if d in category_map]
        unlocks = [
            target
            for target in prep_order
            if doc_id in DOCUMENT_DEPENDENCIES.get(target, ())
        ]
        is_req = doc_id in required_set

        if is_req and status == "available":
            ready_count += 1

        tip_bundle = _PREP_TIPS.get(doc_id, {})
        tip = tip_bundle.get(locale) or tip_bundle.get("en") or "Prepare original and clear copy."

        checklist.append(
            ChecklistItem(
                document_id=doc_id,
                label=_doc_label(doc_id, locale),
                category=category_map[doc_id],
                status=status,  # type: ignore[arg-type]
                provenance=provenance,
                depends_on=deps,
                preparation_step_order=order_index[doc_id],
                preparation_tip=tip,
                issued_by=_ISSUED_BY.get(doc_id, {}).get(locale, ""),
                required_for_scheme=is_req,
            )
        )

        dependency_map.append(
            DocumentDependencyNode(
                document_id=doc_id,
                label=_doc_label(doc_id, locale),
                depends_on=deps,
                unlocks=unlocks,
                status=status,
                order=order_index[doc_id],
            )
        )

        # Missing / not_declared / expired / declared mismatch issues for required docs
        if is_req and status == "missing":
            add_issue(
                "missing",
                "high",
                [doc_id],
                "document_status",
                f"Missing required document: {_doc_label(doc_id, locale)}",
                "Marked as missing in your citizen profile.",
                tip,
            )
        elif is_req and status == "not_declared":
            add_issue(
                "not_declared",
                "medium",
                [doc_id],
                "document_status",
                f"Document status unknown: {_doc_label(doc_id, locale)}",
                "This prerequisite is required but has not been confirmed yet.",
                f"Confirm whether {_doc_label(doc_id, locale)} is available, missing, expired, or has a mismatch.",
            )
        elif status == "expired":
            exp_note = ""
            if ev_by_doc.get(doc_id) and ev_by_doc[doc_id][0].expiry_date:
                exp_note = f" (expired on {ev_by_doc[doc_id][0].expiry_date.isoformat()})"
            add_issue(
                "expired",
                "high",
                [doc_id],
                "expiry_date",
                f"Expired document: {_doc_label(doc_id, locale)}",
                f"Document is marked expired{exp_note}.",
                "Renew this certificate at your local issuing office / portal before submitting the application.",
            )
        elif status == "mismatch":
            note = profile_doc_notes.get(doc_id) or "Details reported as mismatched."
            add_issue(
                "name_mismatch",
                "high",
                [doc_id],
                "document_status",
                f"Declared mismatch on {_doc_label(doc_id, locale)}",
                note,
                "Align spelling, DOB, or address with your primary identity proof before applying.",
            )

        # Provenance conflicts (e.g., digitally verified while missing/expired)
        for entry in ev_by_doc.get(doc_id, []):
            if entry.provenance == "digitally_verified" and (
                entry.status in {"missing", "expired", "mismatch"}
                or (entry.expiry_date and entry.expiry_date < today)
            ):
                add_issue(
                    "provenance_conflict",
                    "high",
                    [doc_id],
                    "provenance",
                    f"Conflicting verification status on {_doc_label(doc_id, locale)}",
                    "Marked as digitally verified while status is missing, expired, or mismatched.",
                    "Re-verify the document status or update its expiry date; digital verification cannot stand for an invalid document.",
                )

    # Duplicate checks (same doc_id entered twice OR same SHA-256 hash reused)
    for doc_id, entries in ev_by_doc.items():
        if len(entries) > 1:
            add_issue(
                "duplicate",
                "medium",
                [doc_id],
                "document_id",
                f"Duplicate entries for {_doc_label(doc_id, locale)}",
                f"{len(entries)} records were provided for the same document type.",
                "Keep only the latest valid copy and remove duplicate entries.",
            )
    for file_hash, docs in hash_to_docs.items():
        if len(docs) > 1:
            add_issue(
                "duplicate",
                "high",
                sorted(set(docs)),
                "file_hash",
                "Same file reused across multiple document slots",
                f"Identical file fingerprint ({file_hash[:10]}...) appears under: {', '.join(docs)}.",
                "Upload the correct, distinct document for each prerequisite slot.",
            )

    # Consistency Checker: Name, DOB, Address across profile + evidence entries
    # 1. Name
    name_records: list[tuple[str, str]] = []
    if profile.display_name:
        name_records.append(("citizen_profile", profile.display_name))
    for entry in ev_list:
        if entry.holder_name:
            name_records.append((entry.document_id, entry.holder_name))
    norm_names = {_normalize_text(v) for _, v in name_records if _normalize_text(v)}
    if len(norm_names) > 1:
        detail_pairs = ", ".join(f"{src}: '{val}'" for src, val in name_records)
        involved = sorted({src for src, _ in name_records if src != "citizen_profile"})
        add_issue(
            "name_mismatch",
            "high",
            involved or ["identity_proof"],
            "name",
            "Name mismatch detected across profile/documents",
            f"Different spellings found — {detail_pairs}.",
            "Standardize the applicant's name (spelling and order) on supporting documents to match primary identity proof.",
        )

    # 2. DOB
    dob_records: list[tuple[str, str]] = []
    if profile.date_of_birth:
        dob_records.append(("citizen_profile", profile.date_of_birth.isoformat()))
    for entry in ev_list:
        if entry.date_of_birth:
            dob_records.append((entry.document_id, entry.date_of_birth.isoformat()))
    distinct_dobs = {val for _, val in dob_records}
    if len(distinct_dobs) > 1:
        detail_pairs = ", ".join(f"{src}: {val}" for src, val in dob_records)
        involved = sorted({src for src, _ in dob_records if src != "citizen_profile"})
        add_issue(
            "dob_mismatch",
            "high",
            involved or ["age_or_birth_certificate"],
            "date_of_birth",
            "Date of Birth mismatch detected",
            f"Conflicting birth dates found — {detail_pairs}.",
            "Correct the date of birth using a birth certificate or school leaving certificate before submitting age-linked schemes.",
        )

    # 3. Address (district / state / pincode)
    addr_records: list[tuple[str, str, str | None, str | None, str | None]] = []
    if profile.location.district or profile.location.state:
        addr_records.append(
            (
                "citizen_profile",
                f"{profile.location.district}, {profile.location.state} {profile.location.pincode or ''}".strip(),
                _normalize_text(profile.location.district),
                _normalize_text(profile.location.state),
                profile.location.pincode,
            )
        )
    for entry in ev_list:
        if entry.address_district or entry.address_state or entry.address_pincode:
            addr_records.append(
                (
                    entry.document_id,
                    f"{entry.address_district or ''}, {entry.address_state or ''} {entry.address_pincode or ''}".strip(),
                    _normalize_text(entry.address_district),
                    _normalize_text(entry.address_state),
                    entry.address_pincode,
                )
            )
    districts = {d for _, _, d, _, _ in addr_records if d}
    states = {s for _, _, _, s, _ in addr_records if s}
    pincodes = {p for _, _, _, _, p in addr_records if p}
    if len(districts) > 1 or len(states) > 1 or len(pincodes) > 1:
        detail_pairs = ", ".join(f"{src}: '{label}'" for src, label, _, _, _ in addr_records)
        involved = sorted({src for src, _, _, _, _ in addr_records if src != "citizen_profile"})
        add_issue(
            "address_mismatch",
            "medium",
            involved or ["address_proof"],
            "address",
            "Address mismatch detected across profile/documents",
            f"Different locations found — {detail_pairs}.",
            "Update your address proof or submit a valid current residence/migrant self-declaration where accepted by the scheme.",
        )

    # Provenance summary for citizen facts
    def infer_provenance(doc_candidates: tuple[str, ...], has_value: bool) -> ProvenanceType:
        if not has_value:
            return "unknown"
        for doc_id in doc_candidates:
            for entry in ev_by_doc.get(doc_id, []):
                if entry.provenance == "digitally_verified":
                    return "digitally_verified"
                if entry.provenance == "document_supported":
                    return "document_supported"
        return "self_reported"

    provenance_summary = [
        FieldProvenanceSummary(
            field="name",
            value_preview=profile.display_name or "Not provided",
            provenance=infer_provenance(("identity_proof",), bool(profile.display_name)),
        ),
        FieldProvenanceSummary(
            field="date_of_birth",
            value_preview=profile.date_of_birth.isoformat()
            if profile.date_of_birth
            else (f"Age {profile.age}" if profile.age is not None else "Not provided"),
            provenance=infer_provenance(
                ("age_or_birth_certificate", "identity_proof"),
                profile.date_of_birth is not None or profile.age is not None,
            ),
        ),
        FieldProvenanceSummary(
            field="address",
            value_preview=f"{profile.location.district}, {profile.location.state}",
            provenance=infer_provenance(
                ("address_proof", "domicile_certificate"),
                bool(profile.location.district and profile.location.state),
            ),
        ),
        FieldProvenanceSummary(
            field="income",
            value_preview=f"Rs. {profile.income.annual_household_income_inr:,}/yr"
            if profile.income.annual_household_income_inr is not None
            else (profile.income.income_bracket or "Not provided"),
            provenance=infer_provenance(
                ("income_certificate", "ration_card"),
                profile.income.annual_household_income_inr is not None
                or profile.income.income_bracket is not None,
            ),
        ),
    ]

    total_required = max(1, len(required_set))
    base_pct = round((ready_count / total_required) * 100)
    high_penalty = sum(10 for i in issues if i.severity == "high")
    readiness_score = max(0, min(100, base_pct - min(40, high_penalty)))

    return DocumentIntelligenceReport(
        scheme_id=str(scheme["id"]) if scheme else None,
        checklist=checklist,
        dependency_map=dependency_map,
        preparation_order=prep_order,
        issues=issues,
        provenance_summary=provenance_summary,
        readiness_score=readiness_score,
        ready_count=ready_count,
        total_required=len(required_set),
        ocr_performed=False,
        external_verification_performed=False,
    )


def _detect_magic_format(raw: bytes) -> str:
    if raw.startswith(b"%PDF-"):
        return "application/pdf"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return "unknown"


def validate_document_upload(
    document_id: str,
    filename: str,
    content_type: str,
    content_base64: str,
    existing_hashes: list[str] | None = None,
) -> UploadValidationResponse:
    """Strictly validate uploaded file bytes in memory (NO disk write, NO OCR)."""
    errors: list[str] = []
    warnings: list[str] = []

    raw_name = filename.strip()
    if "\x00" in raw_name or ".." in raw_name or "/" in raw_name or "\\" in raw_name:
        errors.append("Invalid filename path characters detected.")
    base_name = Path(raw_name.replace("\\", "/")).name
    ext = Path(base_name).suffix.lower()
    sanitized = _SAFE_NAME_RE.sub("_", base_name)[:120] or "upload"

    if ext not in _ALLOWED_EXTENSIONS:
        errors.append(
            f"Unsupported file extension '{ext or '(none)'}'. Allowed: .pdf, .jpg, .jpeg, .png."
        )

    declared_mime = content_type.strip().lower()
    if declared_mime not in _ALLOWED_MIME_TYPES:
        errors.append(
            f"Unsupported content type '{declared_mime}'. Allowed: application/pdf, image/jpeg, image/png."
        )

    # Strip optional data URL prefix safely
    b64_payload = content_base64.strip()
    if b64_payload.startswith("data:") and "," in b64_payload:
        b64_payload = b64_payload.split(",", 1)[1].strip()

    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except (binascii.Error, ValueError):
        return UploadValidationResponse(
            valid=False,
            document_id=document_id,
            sanitized_filename=sanitized,
            detected_format="invalid_base64",
            size_bytes=0,
            sha256="",
            is_duplicate=False,
            errors=errors + ["Uploaded content is not valid base64 data."],
            warnings=warnings,
            ocr_performed=False,
            external_verification_performed=False,
            file_stored=False,
        )

    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        errors.append("Uploaded file is empty (0 bytes).")
    elif size_bytes > _MAX_UPLOAD_BYTES:
        errors.append(
            f"File exceeds maximum allowed size of 2 MB ({size_bytes} bytes received)."
        )

    detected = _detect_magic_format(raw_bytes)
    if size_bytes > 0 and detected == "unknown":
        errors.append(
            "File signature (magic bytes) does not match PDF, JPEG, or PNG format."
        )
    elif detected != "unknown" and declared_mime in _ALLOWED_MIME_TYPES and detected != declared_mime:
        errors.append(
            f"File content signature ({detected}) does not match declared type ({declared_mime})."
        )

    sha256 = hashlib.sha256(raw_bytes).hexdigest() if raw_bytes else ""
    existing_set = {h.strip().lower() for h in (existing_hashes or []) if h.strip()}
    is_duplicate = bool(sha256 and sha256 in existing_set)
    if is_duplicate:
        warnings.append(
            "This exact file hash already exists in your current submission (possible duplicate upload)."
        )

    warnings.append(
        "File content was checked for format/integrity only. No OCR, external government verification, or disk storage was performed."
    )

    return UploadValidationResponse(
        valid=len(errors) == 0,
        document_id=document_id,
        sanitized_filename=sanitized,
        detected_format=detected,
        size_bytes=size_bytes,
        sha256=sha256,
        is_duplicate=is_duplicate,
        errors=errors,
        warnings=warnings,
        ocr_performed=False,
        external_verification_performed=False,
        file_stored=False,
    )
