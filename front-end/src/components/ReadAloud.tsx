"use client";

import React from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { useSpeech } from "@/lib/speech";
import { SpeakerIcon, SpeakerOffIcon } from "./Icons";
import { secondaryBtn } from "./ui";

export function ReadAloud({ text }: { text: string }) {
  const { locale, u } = useLanguage();
  const { speaking, problem, speak, stopSpeaking } = useSpeech(locale);
  return (
    <div className="no-print">
      <button type="button" onClick={() => (speaking ? stopSpeaking() : speak(text))} className={secondaryBtn}>
        {speaking ? <SpeakerOffIcon /> : <SpeakerIcon />}
        {u(speaking ? "stopListen" : "listen")}
      </button>
      {problem && <p role="status" className="mt-2 text-accent-ink">{u(problem)}</p>}
    </div>
  );
}
