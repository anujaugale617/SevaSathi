"use client";

import React, { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@/types/profile";

interface VoiceAssistantBarProps {
  textToRead: string;
  locale: LocaleCode;
  onTranscript?: (transcript: string) => void;
}

const SPEECH_LANG_MAP: Record<LocaleCode, string> = {
  en: "en-IN",
  mr: "mr-IN",
  hi: "hi-IN",
};

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function pickVoice(targetLang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const exact = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
  if (exact) return exact;
  const prefix = targetLang.split("-")[0].toLowerCase();
  return voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) || null;
}

export function VoiceAssistantBar({
  textToRead,
  locale,
  onTranscript,
}: VoiceAssistantBarProps) {
  const [ttsSupported, setTtsSupported] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setTtsSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    const w = window as unknown as Record<string, unknown>;
    setSttSupported(
      typeof window !== "undefined" &&
        ("SpeechRecognition" in w || "webkitSpeechRecognition" in w)
    );
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore already-stopped recognition instances.
      }
    };
  }, []);

  // Stop any active speech/recognition whenever the active language switches.
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already-stopped recognition instances.
    }
    recognitionRef.current = null;
    setSpeaking(false);
    setListening(false);
    setVoiceNote(null);
  }, [locale]);

  const handleSpeak = () => {
    if (!ttsSupported) {
      setVoiceNote("Text-to-Speech is not supported in this browser.");
      return;
    }
    setVoiceNote(null);
    window.speechSynthesis.cancel();

    const targetLang = SPEECH_LANG_MAP[locale];
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = targetLang;
    utterance.rate = 0.95;

    const matchedVoice = pickVoice(targetLang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    } else if (locale !== "en") {
      setVoiceNote(
        `No local ${targetLang} voice pack detected on this device; attempting browser default speech.`
      );
    }

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setVoiceNote(`Voice playback unavailable for ${targetLang} on this device.`);
    };
    window.speechSynthesis.speak(utterance);
  };

  const handleStopSpeak = () => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const handleStopListen = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already-stopped recognition instances.
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const handleListen = () => {
    if (!sttSupported) {
      setVoiceNote("Voice input (SpeechRecognition) is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    setVoiceNote(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return;

    const recognition = new Rec();
    recognition.lang = SPEECH_LANG_MAP[locale];
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (ev) => {
      const phrase = ev.results?.[0]?.[0]?.transcript || "";
      setLastTranscript(phrase);
      if (phrase && onTranscript) onTranscript(phrase);
    };
    recognition.onerror = (ev) => {
      recognitionRef.current = null;
      setListening(false);
      setVoiceNote(`Voice input stopped (${ev.error || "permission denied or unavailable"}).`);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };

    try {
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceNote("Could not start microphone listening.");
    }
  };

  return (
    <div className="no-print rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#14534B]">
            Voice Assistance (Built-in Browser Web Speech API · {SPEECH_LANG_MAP[locale]})
          </h3>
          <p className="mt-0.5 text-[11px] text-[#525C6E]">
            Zero external speech packages or cloud audio storage. Audio never leaves your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!speaking ? (
            <button
              type="button"
              onClick={handleSpeak}
              className="cursor-pointer rounded-full bg-[#14534B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E3D37]"
            >
              Read Aloud ({locale.toUpperCase()})
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopSpeak}
              className="cursor-pointer rounded-full bg-[#C96A1E] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Stop Reading
            </button>
          )}
          {!listening ? (
            <button
              type="button"
              onClick={handleListen}
              className="cursor-pointer rounded-full border border-[#14534B]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14534B] hover:bg-[#EFF5F3]"
            >
              Speak Question
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopListen}
              className="cursor-pointer rounded-full border border-[#C96A1E] bg-[#FDF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#9A4E10]"
            >
              Stop Listening
            </button>
          )}
        </div>
      </div>

      {lastTranscript && (
        <p className="mt-2 rounded-lg bg-[#EFF5F3] px-3 py-1.5 text-xs text-[#14534B]">
          Heard ({SPEECH_LANG_MAP[locale]}): <strong>{lastTranscript}</strong>
        </p>
      )}
      {voiceNote && (
        <p className="mt-2 rounded-lg bg-[#FDF6EE] px-3 py-1.5 text-xs text-[#7A3F0E]">
          {voiceNote}
        </p>
      )}
    </div>
  );
}
