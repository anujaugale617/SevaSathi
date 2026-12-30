"use client";

import { useEffect, useState } from "react";
import { STARK_MODES, type StarkMode, type StarkState } from "@/lib/starkProcessing";
import { useLanguage } from "@/lib/LanguageContext";
import { CheckCircleIcon } from "./Icons";

const TRANSLATIONS: Record<"hi" | "mr", Record<StarkMode, [label: string, detail: string]>> = {
  hi: {
    searching: ["उपलब्ध योजनाओं की खोज", "सेवासाथी की समीक्षा की गई योजना सूची लोड हो रही है।"],
    analyzing: ["नागरिक की जानकारी का विश्लेषण", "आपकी दी गई जानकारी पर काम जारी है।"],
    matching: ["पात्रता मानदंडों की तुलना", "आपकी जानकारी की योजना के नियमों से तुलना हो रही है।"],
    eligibility: ["पात्रता मानदंडों की तुलना", "नियमों के अनुसार जाँच का अनुरोध भेजा है; यह सरकारी स्वीकृति नहीं है।"],
    fetching: ["आधिकारिक जानकारी प्राप्त की जा रही है", "आधिकारिक स्रोत से जानकारी प्राप्त हो रही है।"],
    documents: ["आवश्यक दस्तावेज़ों की समीक्षा", "दी गई जानकारी और ज़रूरी दस्तावेज़ जाँचे जा रहे हैं; पहचान का सत्यापन नहीं।"],
    recommendations: ["सुझाव तैयार किए जा रहे हैं", "सेवासाथी से आपकी आवेदन योजना का अनुरोध किया है।"],
    waiting: ["आपके अनुरोध पर कार्रवाई जारी है", "सेवासाथी के जवाब की प्रतीक्षा है।"],
    extended: ["अधिक समय लग रहा है", "अनुरोध में अधिक समय लग रहा है। आप साइट का उपयोग जारी रख सकते हैं।"],
    almost: ["जवाब प्राप्त हुआ", "सर्वर ने जवाब दिया है। परिणाम पढ़ा जा रहा है।"],
    generating: ["परिणाम को अंतिम रूप", "जवाब दिखाने की तैयारी हो रही है।"],
    completed: ["अनुरोध पूरा हुआ", "परिणाम तैयार है।"],
  },
  mr: {
    searching: ["उपलब्ध योजनांचा शोध", "सेवासाथीची तपासलेली योजना सूची लोड होत आहे."],
    analyzing: ["नागरिकाच्या माहितीचे विश्लेषण", "तुम्ही दिलेल्या माहितीवर काम सुरू आहे."],
    matching: ["पात्रता निकषांची तुलना", "तुमच्या माहितीची योजनांच्या नियमांशी तुलना होत आहे."],
    eligibility: ["पात्रता निकषांची तुलना", "नियमांनुसार तपासणीची विनंती केली आहे; ही सरकारी मंजुरी नाही."],
    fetching: ["अधिकृत माहिती मिळवली जात आहे", "अधिकृत स्रोताकडून माहिती मिळवली जात आहे."],
    documents: ["आवश्यक कागदपत्रांचा आढावा", "दिलेली माहिती आणि आवश्यक कागदपत्रे तपासली जात आहेत; ओळख पडताळणी नाही."],
    recommendations: ["शिफारसी तयार केल्या जात आहेत", "सेवासाथीकडे तुमच्या अर्जाच्या आराखड्याची विनंती केली आहे."],
    waiting: ["तुमच्या विनंतीवर प्रक्रिया सुरू आहे", "सेवासाथीच्या उत्तराची प्रतीक्षा आहे."],
    extended: ["अधिक वेळ लागत आहे", "विनंतीला जास्त वेळ लागत आहे. तुम्ही साइट वापरणे सुरू ठेवू शकता."],
    almost: ["उत्तर मिळाले", "सर्वरचे उत्तर आले आहे. निकाल वाचला जात आहे."],
    generating: ["निकालाला अंतिम रूप", "उत्तर दाखवण्याची तयारी होत आहे."],
    completed: ["विनंती पूर्ण झाली", "निकाल तयार आहे."],
  },
};

/** STARK AI identity: linked nodes, for rules and facts being compared. */
export function StarkMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#14534B" />
      <path d="M18 10 10.5 22.5h15L18 10Zm0 0v8.5m0 0-7.5 4m7.5-4 7.5 4" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <g fill="#fff"><circle cx="18" cy="10" r="2.6" /><circle cx="10.5" cy="22.5" r="2.6" /><circle cx="25.5" cy="22.5" r="2.6" /></g>
      <circle cx="18" cy="18.5" r="2" fill="#9CCBBE" />
    </svg>
  );
}

/** Measured waiting time: the only number shown, because the backend reports no percentage. */
function Elapsed() {
  const { u } = useLanguage();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span aria-hidden="true" className="stark-elapsed">{u("procElapsed")}: {seconds}s</span>;
}

export function StarkAILoader({ state }: { state: StarkState }) {
  const { locale, u } = useLanguage();
  // Retain the outgoing status briefly for a real fade, without delaying requests.
  const [shown, setShown] = useState<StarkMode | null>(null);
  // Only stages this request really reported; upcoming ones are never guessed.
  const [trail, setTrail] = useState<{ id: number; modes: StarkMode[] }>({ id: 0, modes: [] });

  useEffect(() => {
    const { mode, requestId } = state;
    if (mode === "idle") {
      const timer = setTimeout(() => setShown(null), 180);
      return () => clearTimeout(timer);
    }
    setShown(mode);
    if (mode === "completed" || mode === "extended") return; // Not stages: a slow stage is still the same stage.
    setTrail((t) => {
      if (t.id !== requestId) return { id: requestId, modes: [mode] };
      return t.modes.includes(mode) ? t : { id: requestId, modes: [...t.modes, mode] };
    });
  }, [state]);

  const mode = state.mode === "idle" ? shown : state.mode;
  if (!mode) return null;
  const text = (m: StarkMode) => (locale === "en" ? [STARK_MODES[m].label, STARK_MODES[m].detail] : TRANSLATIONS[locale][m]);
  const [label, detail] = text(mode);
  const done = mode === "completed";
  const stages = trail.id === state.requestId ? trail.modes : [];

  return (
    <div className={`stark-loader no-print ${state.mode === "idle" ? "stark-loader-exit" : ""}`} data-stark-state={state.mode} data-done={done || undefined}>
      <div className="stark-loader-head">
        <StarkMark className="h-7 w-7" />
        <span className="stark-eyebrow">STARK AI</span>
        {state.active && <Elapsed key={state.requestId} />}
        <span className="stark-chip"><i aria-hidden="true" />{u(done ? "procDone" : "procActive")}</span>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <p className="stark-status-label">{label}</p>
        <p className="stark-status-detail">{detail}</p>
      </div>
      <div aria-hidden="true" className="stark-bar"><span /></div>
      {stages.length > 1 && (
        <ol className="stark-trail" aria-label={u("procTrail")}>
          {stages.map((m, i) => {
            const current = !done && i === stages.length - 1;
            return (
              <li key={m} aria-current={current ? "step" : undefined}>
                {current ? <i aria-hidden="true" /> : <CheckCircleIcon className="h-4 w-4 shrink-0" />}
                {text(m)[0]}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
