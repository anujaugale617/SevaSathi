"""Backend localized messages for English, Marathi, and Hindi."""

from __future__ import annotations

from app.core.constants import LocaleCode

_MESSAGES: dict[str, dict[LocaleCode, str]] = {
    "profile_created": {
        "en": "Universal Citizen Profile created (Phase 1 temporary in-memory store).",
        "mr": "सार्वत्रिक नागरिक प्रोफाईल तयार झाले (टप्पा १ तात्पुरती मेमरी साठवणूक).",
        "hi": "सार्वभौमिक नागरिक प्रोफ़ाइल तैयार हुई (चरण 1 अस्थायी मेमोरी संग्रह)।",
    },
    "profile_updated": {
        "en": "Universal Citizen Profile updated.",
        "mr": "सार्वत्रिक नागरिक प्रोफाईल अद्ययावत झाले.",
        "hi": "सार्वभौमिक नागरिक प्रोफ़ाइल अपडेट की गई।",
    },
    "profile_deleted": {
        "en": "Universal Citizen Profile removed.",
        "mr": "सार्वत्रिक नागरिक प्रोफाईल काढून टाकले.",
        "hi": "सार्वभौमिक नागरिक प्रोफ़ाइल हटा दी गई।",
    },
    "profile_valid": {
        "en": "Profile validated successfully.",
        "mr": "प्रोफाईलची तपासणी यशस्वी झाली.",
        "hi": "प्रोफ़ाइल सफलतापूर्वक सत्यापित हुई।",
    },
    "profile_not_found": {
        "en": "Profile not found.",
        "mr": "प्रोफाईल आढळले नाही.",
        "hi": "प्रोफ़ाइल नहीं मिली।",
    },
    "warn_minor_senior_conflict": {
        "en": "Age is under 18 while 'Senior Citizens' is selected — verify whether you are applying for a family member.",
        "mr": "वय १८ पेक्षा कमी आहे पण 'ज्येष्ठ नागरिक' निवडले आहे — कुटुंबातील सदस्यासाठी अर्ज करत आहात का ते तपासा.",
        "hi": "आयु 18 वर्ष से कम है जबकि 'वरिष्ठ नागरिक' चुना गया है — जांचें कि क्या यह परिवार के सदस्य के लिए है।",
    },
    "warn_senior_child_conflict": {
        "en": "Age is 60 or above while 'Children and Adolescents' is selected — verify category selection.",
        "mr": "वय ६० किंवा अधिक आहे पण 'मुले आणि किशोरवयीन' निवडले आहे — वर्गवारी तपासा.",
        "hi": "आयु 60 या अधिक है जबकि 'बच्चे और किशोर' चुना गया है — श्रेणी की जांच करें।",
    },
    "warn_doc_expired": {
        "en": "Some documents are marked expired and may need renewal before applying.",
        "mr": "काही कागदपत्रे कालबाह्य म्हणून चिन्हांकित आहेत — अर्ज करण्यापूर्वी नूतनीकरण आवश्यक ठरू शकते.",
        "hi": "कुछ दस्तावेज़ समाप्त (एक्सपायर्ड) चिह्नित हैं — आवेदन से पहले नवीनीकरण आवश्यक हो सकता है।",
    },
    "warn_doc_mismatch": {
        "en": "Some documents have detail mismatches that can delay verification.",
        "mr": "काही कागदपत्रांमध्ये माहितीची तफावत आहे त्यामुळे पडताळणीस विलंब होऊ शकतो.",
        "hi": "कुछ दस्तावेज़ों में विवरण का मिलान नहीं है जिससे सत्यापन में देरी हो सकती है।",
    },
    "warn_no_documents": {
        "en": "No document statuses selected yet. Add available documents to improve readiness.",
        "mr": "अद्याप कोणत्याही कागदपत्राची स्थिती निवडलेली नाही. सज्जता वाढवण्यासाठी उपलब्ध कागदपत्रे निवडा.",
        "hi": "अभी तक किसी दस्तावेज़ की स्थिति नहीं चुनी गई है। तैयारी बढ़ाने के लिए उपलब्ध दस्तावेज़ चुनें।",
    },
}


def resolve_locale(raw: str | None) -> LocaleCode:
    if raw:
        candidate = raw.strip().lower()[:2]
        if candidate in {"en", "mr", "hi"}:
            return candidate  # type: ignore[return-value]
    return "en"


def get_message(key: str, locale: LocaleCode = "en") -> str:
    bundle = _MESSAGES.get(key)
    if not bundle:
        return key
    return bundle.get(locale, bundle["en"])
