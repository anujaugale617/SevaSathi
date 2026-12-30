"""Canonical domain constants for SEVA SATHI.

The seven citizen categories reflect the exact user-approved list:
1. Women
2. Children and Adolescents
3. Students and Youth
4. Farmers and Agricultural Workers
5. Unorganised and Daily-Wage Workers
6. Senior Citizens
7. Persons with Disabilities
"""

from __future__ import annotations

from typing import Literal

LocaleCode = Literal["en", "mr", "hi"]
SUPPORTED_LOCALES: tuple[LocaleCode, ...] = ("en", "mr", "hi")

DISCLAIMER: dict[LocaleCode, str] = {
    "en": "SEVA SATHI is an independent citizen-assistance platform and is not a government website. Eligibility recommendations are preliminary. Final eligibility and approval are determined by the competent government authority.",
    "hi": "सेवा साथी एक स्वतंत्र नागरिक सहायता मंच है, सरकारी वेबसाइट नहीं। पात्रता के सुझाव प्रारंभिक हैं। अंतिम पात्रता और मंज़ूरी सक्षम सरकारी प्राधिकरण तय करता है।",
    "mr": "सेवा साथी हे स्वतंत्र नागरिक सहाय्य व्यासपीठ आहे, सरकारी संकेतस्थळ नाही. पात्रतेच्या शिफारसी प्राथमिक आहेत. अंतिम पात्रता आणि मंजुरी सक्षम सरकारी प्राधिकरण ठरवते.",
}

LOCALE_LABELS: dict[str, dict[str, str]] = {
    "en": {"code": "en", "label": "English", "native_label": "English"},
    "mr": {"code": "mr", "label": "Marathi", "native_label": "मराठी"},
    "hi": {"code": "hi", "label": "Hindi", "native_label": "हिन्दी"},
}

# Exact 7 approved citizen categories (order preserved).
CITIZEN_CATEGORIES: tuple[dict[str, object], ...] = (
    {
        "id": "women",
        "order": 1,
        "label": {
            "en": "Women",
            "mr": "महिला",
            "hi": "महिलाएँ",
        },
        "description": {
            "en": "Maternal health, livelihood, safety, financial support, and household entitlements.",
            "mr": "मातृ आरोग्य, उपजीविका, सुरक्षा, आर्थिक सहाय्य आणि कुटुंब कल्याण योजना.",
            "hi": "मातृ स्वास्थ्य, आजीविका, सुरक्षा, वित्तीय सहायता और परिवार कल्याण योजनाएँ।",
        },
    },
    {
        "id": "children_adolescents",
        "order": 2,
        "label": {
            "en": "Children and Adolescents",
            "mr": "मुले आणि किशोरवयीन",
            "hi": "बच्चे और किशोर",
        },
        "description": {
            "en": "Nutrition, immunization, protection, birth certificates, and foundational support.",
            "mr": "पोषण, लसीकरण, संरक्षण, जन्म प्रमाणपत्र आणि मूलभूत सहाय्य.",
            "hi": "पोषण, टीकाकरण, सुरक्षा, जन्म प्रमाण पत्र और बुनियादी सहायता।",
        },
    },
    {
        "id": "students_youth",
        "order": 3,
        "label": {
            "en": "Students and Youth",
            "mr": "विद्यार्थी आणि युवक",
            "hi": "छात्र और युवा",
        },
        "description": {
            "en": "Scholarships, skill training, exam fee waivers, hostels, and early-career support.",
            "mr": "शिष्यवृत्ती, कौशल्य प्रशिक्षण, परीक्षा शुल्क सवलत, वसतिगृह आणि करिअर सहाय्य.",
            "hi": "छात्रवृत्ति, कौशल प्रशिक्षण, परीक्षा शुल्क छूट, छात्रावास और करियर सहायता।",
        },
    },
    {
        "id": "farmers_agricultural_workers",
        "order": 4,
        "label": {
            "en": "Farmers and Agricultural Workers",
            "mr": "शेतकरी आणि शेतमजूर",
            "hi": "किसान और कृषि श्रमिक",
        },
        "description": {
            "en": "Income support, crop insurance, irrigation, equipment subsidies, and land record guidance.",
            "mr": "उत्पन्न सहाय्य, पीक विमा, सिंचन, अवजारे अनुदान आणि सातबारा/जमीन नोंद मार्गदर्शन.",
            "hi": "आय सहायता, फसल बीमा, सिंचाई, उपकरण सब्सिडी और भूमि रिकॉर्ड मार्गदर्शन।",
        },
    },
    {
        "id": "unorganised_daily_wage_workers",
        "order": 5,
        "label": {
            "en": "Unorganised and Daily-Wage Workers",
            "mr": "असंघटित आणि रोजंदारी कामगार",
            "hi": "असंगठित और दिहाड़ी मजदूर",
        },
        "description": {
            "en": "Social security, construction worker boards, accident cover, and wage livelihood aid.",
            "mr": "सामाजिक सुरक्षा, बांधकाम कामगार मंडळ, अपघात विमा आणि रोजगार सहाय्य.",
            "hi": "सामाजिक सुरक्षा, निर्माण श्रमिक बोर्ड, दुर्घटना बीमा और आजीविका सहायता।",
        },
    },
    {
        "id": "senior_citizens",
        "order": 6,
        "label": {
            "en": "Senior Citizens",
            "mr": "ज्येष्ठ नागरिक",
            "hi": "वरिष्ठ नागरिक",
        },
        "description": {
            "en": "Pensions, healthcare coverage, age proof certificates, and dignified-living benefits.",
            "mr": "निवृत्तीवेतन, आरोग्य संरक्षण, वयाचा दाखला आणि सन्मानजनक जीवन सहाय्य.",
            "hi": "पेंशन, स्वास्थ्य सुरक्षा, आयु प्रमाण पत्र और सम्मानजनक जीवन सहायता।",
        },
    },
    {
        "id": "persons_with_disabilities",
        "order": 7,
        "label": {
            "en": "Persons with Disabilities",
            "mr": "दिव्यांग व्यक्ती",
            "hi": "दिव्यांगजन",
        },
        "description": {
            "en": "Disability certificates, assistive devices, pensions, education, and accessibility aid.",
            "mr": "दिव्यांग प्रमाणपत्र, सहाय्यक साधने, पेन्शन, शिक्षण आणि सुलभता सहाय्य.",
            "hi": "दिव्यांग प्रमाण पत्र, सहायक उपकरण, पेंशन, शिक्षा और सुगमता सहायता।",
        },
    },
)

VALID_CITIZEN_CATEGORY_IDS: frozenset[str] = frozenset(
    str(item["id"]) for item in CITIZEN_CATEGORIES
)

# Configurable multi-occupation catalog (citizens may select multiple + add custom).
OCCUPATIONS: tuple[dict[str, object], ...] = (
    {
        "id": "farmer",
        "label": {"en": "Farmer (Cultivator)", "mr": "शेतकरी (कास्तकार)", "hi": "किसान (कृषक)"},
    },
    {
        "id": "agricultural_worker",
        "label": {"en": "Agricultural Worker", "mr": "शेतमजूर", "hi": "कृषि श्रमिक"},
    },
    {
        "id": "daily_wage_worker",
        "label": {"en": "Daily-Wage Worker", "mr": "रोजंदारी कामगार", "hi": "दिहाड़ी मजदूर"},
    },
    {
        "id": "construction_worker",
        "label": {"en": "Construction Worker", "mr": "बांधकाम कामगार", "hi": "निर्माण श्रमिक"},
    },
    {
        "id": "domestic_worker",
        "label": {"en": "Domestic Worker", "mr": "घरगुती कामगार", "hi": "घरेलू कामगार"},
    },
    {
        "id": "street_vendor",
        "label": {"en": "Street Vendor / Hawker", "mr": "फेरीवाला / पथविक्रेता", "hi": "रेहड़ी-पटरी विक्रेता"},
    },
    {
        "id": "artisan_craftsperson",
        "label": {"en": "Artisan / Craftsperson", "mr": "कारागीर / हस्तकलाकार", "hi": "कारीगर / शिल्पकार"},
    },
    {
        "id": "gig_delivery_worker",
        "label": {"en": "Gig / Delivery / Transport", "mr": "गिग / वितरण / वाहतूक कामगार", "hi": "गिग / डिलीवरी / परिवहन श्रमिक"},
    },
    {
        "id": "student",
        "label": {"en": "Student", "mr": "विद्यार्थी", "hi": "छात्र"},
    },
    {
        "id": "homemaker",
        "label": {"en": "Homemaker", "mr": "गृहिणी", "hi": "गृहिणी"},
    },
    {
        "id": "self_employed",
        "label": {"en": "Self-Employed / Small Business", "mr": "स्वयंरोजगार / लघु व्यवसाय", "hi": "स्वरोजगार / लघु व्यवसाय"},
    },
    {
        "id": "salaried_private",
        "label": {"en": "Salaried (Private Sector)", "mr": "पगारदार (खाजगी क्षेत्र)", "hi": "वेतनभोगी (निजी क्षेत्र)"},
    },
    {
        "id": "retired_pensioner",
        "label": {"en": "Retired / Pensioner", "mr": "निवृत्त / पेन्शनधारक", "hi": "सेवानिवृत्त / पेंशनभोगी"},
    },
    {
        "id": "unemployed_seeking_work",
        "label": {"en": "Unemployed / Seeking Work", "mr": "बेरोजगार / कामाच्या शोधात", "hi": "बेरोजगार / कार्य की तलाश में"},
    },
    {
        "id": "animal_husbandry_dairy",
        "label": {"en": "Dairy / Livestock / Fishery", "mr": "दुग्धव्यवसाय / पशुपालन / मत्स्यव्यवसाय", "hi": "डेयरी / पशुपालन / मत्स्य पालन"},
    },
    {
        "id": "teacher",
        "label": {"en": "Teacher", "mr": "शिक्षक", "hi": "शिक्षक"},
    },
    {
        "id": "government_employee",
        "label": {"en": "Government Employee", "mr": "सरकारी कर्मचारी", "hi": "सरकारी कर्मचारी"},
    },
    {
        "id": "small_business_owner",
        "label": {"en": "Small Business Owner", "mr": "लघु उद्योजक / दुकानदार", "hi": "छोटे व्यवसाय के मालिक"},
    },
    {
        "id": "entrepreneur",
        "label": {"en": "Entrepreneur / Start-up", "mr": "उद्योजक / स्टार्टअप", "hi": "उद्यमी / स्टार्टअप"},
    },
    {
        "id": "fisher",
        "label": {"en": "Fisherman / Fish Worker", "mr": "मच्छीमार / मत्स्य कामगार", "hi": "मछुआरा / मत्स्य श्रमिक"},
    },
    {
        "id": "other",
        "label": {"en": "Other Occupation", "mr": "इतर व्यवसाय", "hi": "अन्य व्यवसाय"},
    },
)

VALID_OCCUPATION_IDS: frozenset[str] = frozenset(
    str(item["id"]) for item in OCCUPATIONS
)

# Common prerequisite document catalog (stores status ONLY — never ID numbers).
DOCUMENT_TYPES: tuple[dict[str, object], ...] = (
    {
        "id": "identity_proof",
        "label": {
            "en": "Identity Proof (e.g., Aadhaar / Voter ID)",
            "mr": "ओळखपत्र (उदा. आधार / मतदार ओळखपत्र)",
            "hi": "पहचान प्रमाण (जैसे आधार / मतदाता पहचान पत्र)",
        },
        "group": "core",
    },
    {
        "id": "address_proof",
        "label": {
            "en": "Address / Residence Proof",
            "mr": "पत्ता / रहिवासी दाखला",
            "hi": "पता / निवास प्रमाण पत्र",
        },
        "group": "core",
    },
    {
        "id": "age_or_birth_certificate",
        "label": {
            "en": "Birth Certificate / Age Proof",
            "mr": "जन्म दाखला / वयाचा पुरावा",
            "hi": "जन्म प्रमाण पत्र / आयु प्रमाण",
        },
        "group": "core",
    },
    {
        "id": "income_certificate",
        "label": {
            "en": "Income Certificate",
            "mr": "उत्पन्नाचा दाखला",
            "hi": "आय प्रमाण पत्र",
        },
        "group": "financial",
    },
    {
        "id": "ration_card",
        "label": {
            "en": "Ration Card",
            "mr": "रेशन कार्ड",
            "hi": "राशन कार्ड",
        },
        "group": "financial",
    },
    {
        "id": "bank_passbook",
        "label": {
            "en": "Bank Account / Passbook (DBT Ready)",
            "mr": "बँक खाते / पासबुक (DBT सुरू)",
            "hi": "बैंक खाता / पासबुक (DBT सक्रिय)",
        },
        "group": "financial",
    },
    {
        "id": "domicile_certificate",
        "label": {
            "en": "Domicile Certificate",
            "mr": "अधिवास प्रमाणपत्र",
            "hi": "मूल निवास (डोमिसाइल) प्रमाण पत्र",
        },
        "group": "category",
    },
    {
        "id": "caste_certificate",
        "label": {
            "en": "Caste / Community Certificate (if applicable)",
            "mr": "जात प्रमाणपत्र (लागू असल्यास)",
            "hi": "जाति प्रमाण पत्र (यदि लागू हो)",
        },
        "group": "category",
    },
    {
        "id": "land_record",
        "label": {
            "en": "Land Record (7/12, Khatauni, or Lease)",
            "mr": "जमीन नोंद (७/१२, उतारा किंवा भाडेकरार)",
            "hi": "भूमि रिकॉर्ड (खतौनी / 7-12 / पट्टा)",
        },
        "group": "occupation",
    },
    {
        "id": "education_certificate",
        "label": {
            "en": "School / College ID or Marksheet",
            "mr": "शाळा / महाविद्यालय ओळखपत्र किंवा गुणपत्रक",
            "hi": "स्कूल / कॉलेज आईडी या अंकतालिका",
        },
        "group": "occupation",
    },
    {
        "id": "worker_registration",
        "label": {
            "en": "Labour / e-Shram / Worker Card",
            "mr": "कामगार नोंदणी / ई-श्रम कार्ड",
            "hi": "श्रमिक पंजीकरण / ई-श्रम कार्ड",
        },
        "group": "occupation",
    },
    {
        "id": "disability_certificate",
        "label": {
            "en": "Disability Certificate / UDID Card",
            "mr": "दिव्यांग प्रमाणपत्र / UDID कार्ड",
            "hi": "दिव्यांग प्रमाण पत्र / UDID कार्ड",
        },
        "group": "category",
    },
)

VALID_DOCUMENT_IDS: frozenset[str] = frozenset(
    str(item["id"]) for item in DOCUMENT_TYPES
)

DOCUMENT_STATUSES: tuple[str, ...] = ("available", "missing", "expired", "mismatch")

INDIAN_STATES: tuple[str, ...] = (
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chhattisgarh",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi (NCT)",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
)
