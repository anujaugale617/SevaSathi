"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@/types/profile";

const LANG: Record<LocaleCode, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };

export type SpeechProblem = "voiceUnsupported" | "micBlocked" | "micFailed" | "noSpeech" | "noVoice";

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  abort: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function recognitionClass(): (new () => Recognition) | undefined {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

function findVoice(lang: string) {
  const voices = window.speechSynthesis.getVoices();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  return (
    voices.find((v) => norm(v) === lang.toLowerCase()) ||
    voices.find((v) => norm(v).startsWith(lang.slice(0, 2)))
  );
}

/** Browser speech input and output. Everything stops on unmount or language change. */
export function useSpeech(locale: LocaleCode) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const recognition = useRef<Recognition | null>(null);

  const stopListening = useCallback(() => {
    recognition.current?.stop();
  }, []);

  const stopSpeaking = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  useEffect(() => {
    // Loading the voice list early lets the first reading use the right voice.
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
    return () => {
      recognition.current?.abort();
      recognition.current = null;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setListening(false);
      setSpeaking(false);
      setProblem(null);
    };
  }, [locale]);

  const listen = useCallback(
    (onText: (text: string) => void) => {
      stopSpeaking();
      setProblem(null);
      const Rec = recognitionClass();
      if (!Rec) return setProblem("voiceUnsupported");
      const rec = new Rec();
      rec.lang = LANG[locale];
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const text = ev.results[0]?.[0]?.transcript?.trim();
        if (text) onText(text);
      };
      rec.onerror = (ev) => {
        if (ev.error === "aborted") return;
        const blocked = ev.error === "not-allowed" || ev.error === "service-not-allowed";
        setProblem(blocked ? "micBlocked" : ev.error === "no-speech" ? "noSpeech" : "micFailed");
      };
      rec.onend = () => {
        if (recognition.current === rec) recognition.current = null;
        setListening(false);
      };
      try {
        recognition.current = rec;
        rec.start();
        setListening(true);
      } catch {
        recognition.current = null;
        setProblem("micFailed");
      }
    },
    [locale, stopSpeaking]
  );

  const speak = useCallback(
    (text: string) => {
      if (!("speechSynthesis" in window)) return setProblem("noVoice");
      window.speechSynthesis.cancel();
      const voice = findVoice(LANG[locale]);
      // An English voice reading Hindi or Marathi is unintelligible, so say so instead.
      if (!voice && locale !== "en") return setProblem("noVoice");
      setProblem(null);
      // Chrome cuts off long utterances, so queue one per sentence.
      const parts = text.replace(/https?:\/\/\S+|[*_#`]/g, "").match(/[^.!?।\n]+[.!?।]*/g) || [];
      const queue = parts.map((p) => p.trim()).filter(Boolean);
      queue.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part);
        u.lang = LANG[locale];
        u.rate = 0.95;
        if (voice) u.voice = voice;
        if (i === queue.length - 1) u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(u);
      });
      setSpeaking(queue.length > 0);
    },
    [locale]
  );

  return { listening, speaking, problem, listen, stopListening, speak, stopSpeaking };
}
