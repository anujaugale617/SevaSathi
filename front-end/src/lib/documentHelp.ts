import type { LocalizedText } from "@/types/profile";

/** Where each document usually comes from. States differ, so the wording stays general. */
export const DOCUMENT_HELP: Record<string, { text: LocalizedText; url?: string }> = {
  identity_proof: {
    text: { en: "Get or update Aadhaar at an Aadhaar centre. Voter ID is also common.", hi: "आधार बनवाने या सुधारने के लिए आधार केंद्र जाएँ। मतदाता पहचान पत्र भी चलता है।", mr: "आधार काढण्यासाठी किंवा दुरुस्त करण्यासाठी आधार केंद्रात जा. मतदार ओळखपत्रही सामान्यतः चालते." },
    url: "https://uidai.gov.in/",
  },
  address_proof: { text: { en: "Often Aadhaar, a ration card or a recent electricity bill.", hi: "अक्सर आधार, राशन कार्ड या हाल का बिजली बिल।", mr: "बहुतेक वेळा आधार, रेशन कार्ड किंवा अलीकडचे वीज बिल." } },
  age_or_birth_certificate: { text: { en: "Ask the municipal office or Gram Panchayat where the birth was registered.", hi: "जहाँ जन्म दर्ज हुआ था, उस नगर पालिका या ग्राम पंचायत से लें।", mr: "जिथे जन्माची नोंद झाली त्या नगरपालिका किंवा ग्रामपंचायतीकडून घ्या." } },
  income_certificate: { text: { en: "Apply at the tehsil office, a CSC or your state's online service portal.", hi: "तहसील कार्यालय, CSC या अपने राज्य के ऑनलाइन सेवा पोर्टल पर आवेदन करें।", mr: "तहसील कार्यालय, CSC किंवा तुमच्या राज्याच्या ऑनलाइन सेवा पोर्टलवर अर्ज करा." } },
  ration_card: { text: { en: "Ask your ration shop or the state food department office.", hi: "राशन दुकान या राज्य के खाद्य विभाग कार्यालय में पूछें।", mr: "रेशन दुकान किंवा राज्याच्या अन्न विभागाच्या कार्यालयात विचारा." } },
  bank_passbook: { text: { en: "Ask your bank or post office to print it. Also ask if the account is linked to Aadhaar for DBT.", hi: "बैंक या डाकघर से पासबुक छपवाएँ। यह भी पूछें कि खाता DBT के लिए आधार से जुड़ा है या नहीं।", mr: "बँक किंवा पोस्टातून पासबुक छापून घ्या. खाते DBT साठी आधारशी जोडलेले आहे का तेही विचारा." } },
  land_record: { text: { en: "Get it from the Talathi, Patwari or tehsil office, or your state's land records website.", hi: "पटवारी, लेखपाल या तहसील कार्यालय से, या राज्य की भूमि रिकॉर्ड वेबसाइट से लें।", mr: "तलाठी किंवा तहसील कार्यालयातून, किंवा राज्याच्या भूमी अभिलेख वेबसाइटवरून घ्या." } },
  education_certificate: { text: { en: "Ask your school, college or board. Many marksheets are also in DigiLocker.", hi: "स्कूल, कॉलेज या बोर्ड से लें। कई अंकतालिकाएँ DigiLocker में भी मिलती हैं।", mr: "शाळा, महाविद्यालय किंवा बोर्डाकडून घ्या. अनेक गुणपत्रके DigiLocker मध्येही मिळतात." }, url: "https://www.digilocker.gov.in/" },
  worker_registration: { text: { en: "Workers can register free on e-Shram. Street vendors should ask the municipal office for a vending certificate.", hi: "श्रमिक ई-श्रम पर मुफ़्त पंजीकरण कर सकते हैं। रेहड़ी-पटरी वाले नगर निकाय से वेंडिंग प्रमाण पत्र माँगें।", mr: "कामगार ई-श्रमवर मोफत नोंदणी करू शकतात. पथविक्रेत्यांनी नगरपालिकेकडे विक्री प्रमाणपत्र मागावे." }, url: "https://eshram.gov.in/" },
  disability_certificate: { text: { en: "Apply for a UDID card online, or ask at a government hospital.", hi: "UDID कार्ड के लिए ऑनलाइन आवेदन करें, या सरकारी अस्पताल में पूछें।", mr: "UDID कार्डसाठी ऑनलाइन अर्ज करा, किंवा सरकारी रुग्णालयात विचारा." }, url: "https://swavlambancard.gov.in/" },
};
