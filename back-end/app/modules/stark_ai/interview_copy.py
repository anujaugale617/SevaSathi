"""Interview questions and choices in the three site languages."""

from __future__ import annotations

from app.core.constants import DOCUMENT_TYPES, OCCUPATIONS, LocaleCode

Text = dict[LocaleCode, str]


def _t(en: str, hi: str, mr: str) -> Text:
    return {"en": en, "hi": hi, "mr": mr}


QUESTIONS: dict[str, Text] = {
    "occupation": _t("What work do you do?", "आप क्या काम करते हैं?", "तुम्ही काय काम करता?"),
    "education_level": _t("What are you studying now?", "आप अभी क्या पढ़ रहे हैं?", "तुम्ही सध्या काय शिकत आहात?"),
    "age": _t("How old are you?", "आपकी उम्र कितनी है?", "तुमचे वय किती आहे?"),
    "state": _t("Which state do you live in?", "आप किस राज्य में रहते हैं?", "तुम्ही कोणत्या राज्यात राहता?"),
    "interests": _t("What kind of help are you looking for? You can choose more than one.", "आप किस तरह की मदद चाहते हैं? एक से ज़्यादा चुन सकते हैं।", "तुम्हाला कोणत्या प्रकारची मदत हवी आहे? एकापेक्षा जास्त निवडू शकता."),
    "gender": _t("Some of these schemes are only for women. What is your gender?", "इनमें से कुछ योजनाएँ केवल महिलाओं के लिए हैं। आपका लिंग क्या है?", "यापैकी काही योजना फक्त महिलांसाठी आहेत. तुमचे लिंग काय आहे?"),
    "annual_income": _t("About how much does your whole family earn in a year? You can also type the amount.", "आपका पूरा परिवार साल में लगभग कितना कमाता है? आप राशि लिख भी सकते हैं।", "तुमचे संपूर्ण कुटुंब वर्षाला साधारण किती कमावते? तुम्ही रक्कम लिहूही शकता."),
    "exact_income": _t("Some schemes have a limit inside that range. What is the yearly family income in rupees, as closely as you know?", "कुछ योजनाओं की सीमा इसी के बीच है। परिवार की सालाना आय लगभग कितने रुपये है?", "काही योजनांची मर्यादा याच दरम्यान आहे. कुटुंबाचे वार्षिक उत्पन्न अंदाजे किती रुपये आहे?"),
    "ration_card": _t("What kind of ration card does your family have?", "आपके परिवार के पास कौन सा राशन कार्ड है?", "तुमच्या कुटुंबाकडे कोणते रेशन कार्ड आहे?"),
    "disability": _t("Do you have a disability? Some schemes are only for persons with disabilities.", "क्या आप दिव्यांग हैं? कुछ योजनाएँ केवल दिव्यांग व्यक्तियों के लिए हैं।", "तुम्ही दिव्यांग आहात का? काही योजना फक्त दिव्यांग व्यक्तींसाठी आहेत."),
    "income_tax_payer": _t("Do you pay income tax?", "क्या आप आयकर देते हैं?", "तुम्ही आयकर भरता का?"),
    "documents": _t("Which of these documents do you have now? Choose all that you have.", "इनमें से कौन से दस्तावेज़ अभी आपके पास हैं? जो हों सब चुनें।", "यापैकी कोणती कागदपत्रे आत्ता तुमच्याकडे आहेत? असतील ती सर्व निवडा."),
}

CHOICES: dict[str, dict[str, Text]] = {
    "occupation": {str(o["id"]): dict(o["label"]) for o in OCCUPATIONS},  # type: ignore[arg-type,misc]
    "education_level": {
        "below_10": _t("Up to Class 10", "कक्षा 10 तक", "इयत्ता 10 वी पर्यंत"),
        "class_12": _t("Class 11 or 12", "कक्षा 11 या 12", "इयत्ता 11 वी किंवा 12 वी"),
        "diploma_iti": _t("Diploma or ITI", "डिप्लोमा या ITI", "पदविका किंवा ITI"),
        "graduate": _t("Degree (BA, BSc, BE and others)", "डिग्री (BA, BSc, BE आदि)", "पदवी (BA, BSc, BE इत्यादी)"),
        "postgraduate": _t("Postgraduate", "स्नातकोत्तर", "पदव्युत्तर"),
    },
    "interests": {
        "education": _t("Scholarships and fees", "छात्रवृत्ति और फ़ीस", "शिष्यवृत्ती आणि शुल्क"),
        "farming": _t("Farming", "खेती", "शेती"),
        "income_support": _t("Regular money support", "नियमित आर्थिक सहायता", "नियमित आर्थिक मदत"),
        "pension": _t("Pension", "पेंशन", "पेन्शन"),
        "health": _t("Health and hospital", "स्वास्थ्य और अस्पताल", "आरोग्य आणि रुग्णालय"),
        "business": _t("Loan for work or business", "काम या व्यवसाय के लिए ऋण", "काम किंवा व्यवसायासाठी कर्ज"),
        "training": _t("Skill training", "कौशल प्रशिक्षण", "कौशल्य प्रशिक्षण"),
        "work_benefits": _t("Worker benefits", "कामगार लाभ", "कामगार लाभ"),
        "insurance": _t("Insurance", "बीमा", "विमा"),
        "women_family": _t("Women, mothers and daughters", "महिलाएँ, माताएँ और बेटियाँ", "महिला, माता आणि मुली"),
        "disability": _t("Disability support", "दिव्यांग सहायता", "दिव्यांग सहाय्य"),
    },
    "gender": {
        "female": _t("Woman", "महिला", "महिला"),
        "male": _t("Man", "पुरुष", "पुरुष"),
        "other": _t("Other", "अन्य", "इतर"),
    },
    "annual_income": {
        "under_100k": _t("Under Rs. 1 lakh", "1 लाख रुपये से कम", "1 लाख रुपयांपेक्षा कमी"),
        "100k_to_250k": _t("Rs. 1 to 2.5 lakh", "1 से 2.5 लाख रुपये", "1 ते 2.5 लाख रुपये"),
        "250k_to_500k": _t("Rs. 2.5 to 5 lakh", "2.5 से 5 लाख रुपये", "2.5 ते 5 लाख रुपये"),
        "500k_to_800k": _t("Rs. 5 to 8 lakh", "5 से 8 लाख रुपये", "5 ते 8 लाख रुपये"),
        "above_800k": _t("Above Rs. 8 lakh", "8 लाख रुपये से ज़्यादा", "8 लाख रुपयांपेक्षा जास्त"),
    },
    "ration_card": {
        "bpl": _t("BPL (Below Poverty Line)", "BPL (गरीबी रेखा से नीचे)", "BPL (दारिद्र्यरेषेखालील)"),
        "aay": _t("Antyodaya (AAY)", "अंत्योदय (AAY)", "अंत्योदय (AAY)"),
        "phh": _t("Priority household (PHH)", "प्राथमिकता परिवार (PHH)", "प्राधान्य कुटुंब (PHH)"),
        "apl": _t("APL (Above Poverty Line)", "APL (गरीबी रेखा से ऊपर)", "APL (दारिद्र्यरेषेवरील)"),
        "none": _t("No ration card", "राशन कार्ड नहीं है", "रेशन कार्ड नाही"),
    },
}
DOCUMENT_LABELS: dict[str, Text] = {str(d["id"]): dict(d["label"]) for d in DOCUMENT_TYPES}  # type: ignore[arg-type,misc]

KINDS = {
    "age": "number", "exact_income": "number", "state": "select", "interests": "multi", "documents": "multi",
    "disability": "boolean", "income_tax_payer": "boolean",
}

COPY: dict[str, Text] = {
    "hello": _t("Tell me a little about yourself in your own words, or answer one question at a time. You can skip any question.", "अपने शब्दों में अपने बारे में थोड़ा बताएँ, या एक-एक सवाल का जवाब दें। कोई भी सवाल छोड़ सकते हैं।", "तुमच्या शब्दांत तुमच्याबद्दल थोडे सांगा, किंवा एकेका प्रश्नाचे उत्तर द्या. कोणताही प्रश्न सोडू शकता."),
    "unclear": _t("I did not understand that.", "मैं यह समझ नहीं पाया।", "मला ते समजले नाही."),
    "done_some": _t("Thank you. I checked your answers against the published rules of {total} schemes. {match} match every rule we could check, and {more} need a few more answers. See the list below.", "धन्यवाद। मैंने आपके जवाब {total} योजनाओं के प्रकाशित नियमों से मिलाए। {match} योजनाएँ जाँचे गए सभी नियमों से मेल खाती हैं, और {more} के लिए कुछ और जवाब चाहिए। नीचे सूची देखें।", "धन्यवाद. मी तुमची उत्तरे {total} योजनांच्या प्रकाशित नियमांशी पडताळली. {match} योजना तपासलेल्या सर्व नियमांशी जुळतात, आणि {more} योजनांसाठी आणखी काही उत्तरे हवीत. खाली यादी पाहा."),
    "done_none": _t("Thank you. None of the {total} schemes in our list matches your answers. You can change an answer, or search myscheme.gov.in for more schemes.", "धन्यवाद। हमारी सूची की {total} योजनाओं में से कोई आपके जवाबों से मेल नहीं खाती। आप जवाब बदल सकते हैं, या myscheme.gov.in पर और योजनाएँ खोज सकते हैं।", "धन्यवाद. आमच्या यादीतील {total} योजनांपैकी एकही तुमच्या उत्तरांशी जुळत नाही. तुम्ही उत्तर बदलू शकता, किंवा myscheme.gov.in वर आणखी योजना शोधू शकता."),
    "other_focus": _t("No scheme in our list for that kind of help matches your answers, so I also looked at other kinds.", "उस तरह की मदद वाली कोई योजना आपके जवाबों से मेल नहीं खाई, इसलिए मैंने दूसरी तरह की योजनाएँ भी देखीं।", "त्या प्रकारच्या मदतीची एकही योजना तुमच्या उत्तरांशी जुळली नाही, म्हणून मी इतर प्रकारच्या योजनाही पाहिल्या."),
}
