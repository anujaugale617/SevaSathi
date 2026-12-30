"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ChatReply, ChatTurn } from "@/types/chat";
import { ApiError, sendChat } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { useSpeech } from "@/lib/speech";
import { Bubble, Composer, MAX_MESSAGE, MuteButton, iconBtn } from "./ChatParts";
import { CloseIcon } from "./Icons";
import { StarkAILoader, StarkMark } from "./StarkAILoader";
import { useStarkAIState } from "@/lib/useStarkAIState";
import { Notice, primaryBtn, secondaryBtn } from "./ui";

interface Message {
  role: ChatTurn["role"];
  text: string;
  reply?: ChatReply;
}

export function ChatWidget() {
  const { locale, t, u } = useLanguage();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<{ question: string; spoken: boolean; message: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  const { state: processing, manager } = useStarkAIState();
  const [muted, setMuted] = useState(false);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onStarkPage = usePathname() === "/stark";
  const speech = useSpeech(locale);
  const { problem, stopListening, speak, stopSpeaking } = speech;

  const close = useCallback(() => {
    stopListening();
    stopSpeaking();
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  }, [stopListening, stopSpeaking]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("open-stark-chat", show);
    return () => window.removeEventListener("open-stark-chat", show);
  }, []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => end.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [messages, thinking, failed, processing.mode, open]);
  useEffect(() => () => request.current?.abort(), []);

  const ask = async (question: string, spoken: boolean, retry = false) => {
    const message = question.trim().slice(0, MAX_MESSAGE);
    if (!message || request.current) return;
    stopSpeaking();
    setFailed(null);
    setText("");
    const past = retry ? messages.slice(0, -1) : messages;
    const history = past.slice(-6).map(({ role, text: said }) => ({ role, text: said.slice(0, 2000) }));
    if (!retry) setMessages([...past, { role: "visitor", text: message }]);
    const controller = new AbortController();
    request.current = controller;
    setThinking(true);
    const requestId = manager.begin("waiting");
    try {
      const reply = await sendChat({ message, history, preferred_language: locale }, controller.signal, (event) => manager.event(requestId, event));
      if (request.current !== controller || controller.signal.aborted) return;
      setMessages((all) => [...all, { role: "assistant", text: reply.answer, reply }]);
      manager.complete(requestId);
      if (spoken && !mutedRef.current) speak(reply.answer);
    } catch (err) {
      if (request.current !== controller) return;
      manager.fail(requestId);
      const cancelled = err instanceof ApiError && err.code === "cancelled";
      setFailed({ question: message, spoken, message: cancelled ? u("stopped") : (err as Error).message });
    } finally {
      manager.fail(requestId);
      if (request.current === controller) {
        request.current = null;
        setThinking(false);
      }
    }
  };

  const stopAll = () => {
    request.current?.abort();
    stopListening();
    stopSpeaking();
  };

  if (!open) {
    // The STARK page has its own conversation, so a second button would confuse.
    return onStarkPage ? null : (
      <button
        ref={opener}
        type="button"
        onClick={() => setOpen(true)}
        className={`no-print fixed bottom-4 right-4 z-40 shadow-lg ${secondaryBtn}`}
      >
        <StarkMark />
        {u("askStark")}
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="STARK AI"
      onKeyDown={(e) => e.key === "Escape" && close()}
      className="chat-in no-print fixed inset-x-0 bottom-0 z-40 flex h-[85dvh] flex-col rounded-t-2xl border border-line bg-canvas shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:h-[min(40rem,85dvh)] sm:w-[25rem] sm:rounded-2xl"
    >
      <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-line bg-white py-2 pl-4 pr-2 text-ink">
        <h2 className="flex items-center gap-2 text-lg font-bold"><StarkMark />STARK AI</h2>
        <div className="flex gap-2">
          <MuteButton
            muted={muted}
            onToggle={() => {
              if (!muted) stopSpeaking();
              setMuted(!muted);
            }}
          />
          <button type="button" aria-label={u("close")} onClick={close} className={iconBtn}><CloseIcon /></button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-live="polite" tabIndex={0} aria-label="STARK AI">
        <p className="leading-relaxed text-ink">{u("chatHello")}</p>
        <p className="text-ink-muted">{u("chatPrivacy")} {u("chatVoicePrivacy")}</p>
        {messages.length === 0 && (
          <div className="flex flex-col items-start gap-2">
            {(["ask1", "ask2", "ask3"] as const).map((key) => (
              <button key={key} type="button" onClick={() => ask(u(key), false)} className={`${secondaryBtn} text-left`}>{u(key)}</button>
            ))}
            <Link href="/stark" onClick={close} className={primaryBtn}>{u("findMySchemes")}</Link>
          </div>
        )}
        {messages.map((m, i) => (
          <Bubble key={i} role={m.role} lang={m.reply?.language} text={m.text} reply={m.reply}>
            {m.reply?.status === "catalog_only" && <p className="mb-2 font-semibold text-accent-ink">{u("chatCatalog")}</p>}
          </Bubble>
        ))}
        <StarkAILoader state={processing} />
        {failed && (
          <Notice tone="warn">
            <p>{failed.message}</p>
            <button type="button" onClick={() => ask(failed.question, failed.spoken, true)} className={`${secondaryBtn} mt-2`}>{t.errors.retry}</button>
          </Notice>
        )}
        {problem && <Notice tone="warn">{u(problem)}</Notice>}
        <div ref={end} />
      </div>

      <Composer
        inputRef={input}
        value={text}
        onChange={setText}
        onSend={ask}
        onStop={stopAll}
        thinking={thinking}
        speech={speech}
        label={u("chatInput")}
      />
    </section>
  );
}
