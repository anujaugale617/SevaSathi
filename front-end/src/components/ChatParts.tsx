"use client";

import React from "react";
import type { ChatReply } from "@/types/chat";
import { useLanguage } from "@/lib/LanguageContext";
import type { useSpeech } from "@/lib/speech";
import { MicIcon, SendIcon, SpeakerIcon, SpeakerOffIcon } from "./Icons";
import { PortalLink, secondaryBtn } from "./ui";

export const MAX_MESSAGE = 600;
export const iconBtn =
  "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-field bg-white text-brand disabled:cursor-not-allowed disabled:opacity-50";

export function Bubble({ role, lang, text, reply, children }: {
  role: "visitor" | "assistant";
  lang?: string;
  text: string;
  reply?: Pick<ChatReply, "sources" | "identifiers_removed">;
  children?: React.ReactNode;
}) {
  const { u } = useLanguage();
  return (
    <div
      lang={lang}
      className={
        role === "visitor"
          ? "ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-brand px-4 py-2 text-white"
          : "mr-4 rounded-2xl border border-line bg-white px-4 py-3 text-ink"
      }
    >
      {children}
      {reply?.identifiers_removed && <p className="mb-2 font-semibold text-accent-ink">{u("chatRemoved")}</p>}
      <p className="whitespace-pre-wrap break-words leading-relaxed">{text}</p>
      {reply?.sources.map((s) => (
        <p key={s.scheme_id} className="mt-2 border-t border-line pt-2">
          <span className="font-semibold">{s.name}</span><br />
          <PortalLink url={s.official_url} />
        </p>
      ))}
    </div>
  );
}

export function MuteButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  const { u } = useLanguage();
  const label = u(muted ? "unmute" : "mute");
  return (
    <button type="button" aria-label={label} title={label} onClick={onToggle} className={iconBtn}>
      {muted ? <SpeakerOffIcon /> : <SpeakerIcon />}
    </button>
  );
}

/** Text box, microphone, send button and the listening/thinking/speaking line. */
export function Composer({ value, onChange, onSend, onStop, thinking, speech, label, inputRef }: {
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string, spoken: boolean) => void;
  onStop: () => void;
  thinking: boolean;
  speech: Pick<ReturnType<typeof useSpeech>, "listening" | "speaking" | "listen">;
  label: string;
  inputRef?: React.Ref<HTMLTextAreaElement>;
}) {
  const { u } = useLanguage();
  const state = speech.listening ? "listening" : thinking ? "thinking" : speech.speaking ? "speaking" : null;
  return (
    <div className="border-t border-line bg-white p-3">
      <div role="status" className="font-semibold text-brand">
        {state && (
          <div className="mb-2 flex items-center justify-between">
            {u(state)}
            <button type="button" onClick={onStop} className={secondaryBtn}>{u("stop")}</button>
          </div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(value, false);
        }}
        className="flex items-end gap-2"
      >
        <button
          type="button"
          aria-label={u("speakQuestion")}
          title={u("speakQuestion")}
          disabled={speech.listening || thinking}
          onClick={() => speech.listen((heard) => onSend(heard, true))}
          className={iconBtn}
        >
          <MicIcon />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          maxLength={MAX_MESSAGE}
          aria-label={label}
          placeholder={label}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend(value, false);
            }
          }}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-field px-3 py-2 text-base"
        />
        <button type="submit" aria-label={u("send")} disabled={thinking || !value.trim()} className={iconBtn}><SendIcon /></button>
      </form>
    </div>
  );
}
