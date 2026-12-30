"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { CitizenFacts, InterviewQuestion, InterviewRequest, InterviewState, InterviewValue } from "@/types/interview";
import { ApiError, fetchStarkContext, sendChat } from "@/lib/api";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { useLanguage } from "@/lib/LanguageContext";
import type { UiKey } from "@/lib/i18n/ui";
import { useSavedProfiles } from "@/lib/profiles";
import { useSpeech } from "@/lib/speech";
import { clearSession, readSession, useStarkSession, writeSession } from "@/lib/starkSession";
import { Bubble, Composer, MAX_MESSAGE, MuteButton } from "./ChatParts";
import { Recommendations } from "./Recommendations";
import { SaveAnswers } from "./SaveAnswers";
import { Notice, card, inputCls, plainBtn, primaryBtn, secondaryBtn } from "./ui";
import { StarkAILoader, StarkMark } from "./StarkAILoader";
import { useStarkAIState } from "@/lib/useStarkAIState";

const BLANK: InterviewState = { facts: {}, answers: {}, skipped: [], pending: null };
const MANY_OPTIONS = 12;

interface Turn {
  say: string | null;
  request: InterviewRequest;
  spoken?: boolean;
}

export function StarkInterview({ onOpenPlan }: { onOpenPlan: (schemeId: string) => void }) {
  const { locale, ready, t, u } = useLanguage();
  const { messages, interview, profileId } = useStarkSession();
  const saved = useSavedProfiles();
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const { state: processing, manager } = useStarkAIState();
  const [failed, setFailed] = useState<{ turn: Turn; message: string } | null>(null);
  const [muted, setMuted] = useState(false);
  const [showSchemes, setShowSchemes] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const running = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const speech = useSpeech(locale);
  const { speak, stopSpeaking, stopListening, problem } = speech;

  const run = useCallback(
    async (turn: Turn, retry = false) => {
      if (running.current) return;
      stopSpeaking();
      setFailed(null);
      setText("");
      if (turn.say && !retry) {
        const now = readSession();
        writeSession({ ...now, messages: [...now.messages, { role: "visitor", text: turn.say, language: locale }] });
      }
      const controller = new AbortController();
      running.current = controller;
      setThinking(true);
      const requestId = manager.begin(turn.request.action === "start" ? "waiting" : "analyzing");
      let answer = "";
      try {
        const reply = await sendChat(
          { message: turn.say?.slice(0, MAX_MESSAGE) || "-", history: [], preferred_language: locale, interview: turn.request, profile_id: readSession().profileId },
          controller.signal,
          (event) => manager.event(requestId, event)
        );
        if (controller.signal.aborted || running.current !== controller) return;
        const now = readSession();
        writeSession({
          ...now,
          interview: reply.interview,
          messages: [...now.messages, {
            role: "assistant",
            text: reply.answer,
            language: reply.language,
            reply: { sources: reply.sources, identifiers_removed: reply.identifiers_removed },
          }],
        });
        answer = reply.answer;
        manager.complete(requestId);
      } catch (err) {
        if (running.current !== controller) return;
        manager.fail(requestId);
        const cancelled = err instanceof ApiError && err.code === "cancelled";
        setFailed({ turn, message: cancelled ? u("stopped") : (err as Error).message });
      } finally {
        manager.fail(requestId); // Also closes a request cancelled while its body was resolving.
        if (running.current === controller) {
          running.current = null;
          setThinking(false);
        }
      }
      if (answer && turn.spoken && !mutedRef.current) speak(answer);
    },
    [locale, speak, stopSpeaking, u, manager]
  );

  // Ask the first question, and ask again in the new language after a change.
  const lastLanguage = messages.at(-1)?.language;
  useEffect(() => {
    if (!ready || failed || running.current || lastLanguage === locale) return;
    const now = readSession().interview;
    run({ say: null, request: { ...stateOf(now ?? BLANK), action: "start" } });
  }, [ready, locale, lastLanguage, run, failed]);
  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    []
  );
  useEffect(() => {
    const frame = requestAnimationFrame(() => log.current?.scrollTo({ top: log.current.scrollHeight }));
    return () => cancelAnimationFrame(frame);
  }, [messages, thinking, failed, processing.mode]);

  const state = stateOf(interview ?? BLANK);
  const send = (said: string, spoken: boolean) => {
    const say = said.trim().slice(0, MAX_MESSAGE);
    if (say) run({ say, spoken, request: { ...state, action: "message" } });
  };
  const restart = (facts: CitizenFacts, from: string | null) => {
    if (running.current) return;
    manager.reset();
    clearSession();
    writeSession({ ...readSession(), profileId: from });
    setShowSchemes(false);
    run({ say: null, request: { ...BLANK, facts, action: "start" } });
  };
  const useProfile = async (id: string) => {
    try {
      const facts = await fetchStarkContext(id, locale);
      restart(facts, id);
    } catch (err) {
      setFailed({ turn: { say: null, request: { ...state, action: "start" } }, message: (err as Error).message });
    }
  };
  /** Clears one answer. STARK asks for it again if a scheme still needs it. */
  const change = (fields: Array<keyof CitizenFacts>, question: string) => {
    const facts = { ...state.facts };
    for (const field of fields) delete facts[field];
    run({ say: null, request: { ...state, facts, skipped: state.skipped.filter((s) => s !== question), action: "start" } });
  };
  const stop = () => {
    running.current?.abort();
    stopListening();
    stopSpeaking();
  };

  const question = interview?.question;
  const visible = Boolean(interview?.can_recommend && (interview.complete || showSchemes));

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-label={u("talkTab")} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-canvas">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-white py-2 pl-4 pr-2 text-ink">
            <h2 className="flex items-center gap-2 text-lg font-bold"><StarkMark />STARK AI</h2>
            <MuteButton
              muted={muted}
              onToggle={() => {
                if (!muted) stopSpeaking();
                setMuted(!muted);
              }}
            />
          </div>
          <div
            ref={log}
            role="log"
            aria-live="polite"
            aria-label="STARK AI"
            tabIndex={0}
            className="min-h-48 max-h-[26rem] space-y-4 overflow-y-auto p-4"
          >
            {messages.map((m, i) => <Bubble key={i} role={m.role} lang={m.language} text={m.text} reply={m.reply} />)}
            <StarkAILoader state={processing} />
            {failed && (
              <Notice tone="warn">
                <p>{failed.message}</p>
                <button type="button" onClick={() => run(failed.turn, true)} className={`${secondaryBtn} mt-2`}>{t.errors.retry}</button>
              </Notice>
            )}
            {problem && <Notice tone="warn">{u(problem)}</Notice>}
          </div>
          {question && !thinking && !failed && (
            <QuestionForm
              key={`${question.field}|${messages.length}`}
              question={question}
              onChoose={(value, say, offered) => run({ say, request: { ...state, action: "choose", value, offered } })}
              onSkip={() => run({ say: u("skipQuestion"), request: { ...state, action: "skip" } })}
            />
          )}
          <Composer value={text} onChange={setText} onSend={send} onStop={stop} thinking={thinking} speech={speech} label={u("talkInput")} />
        </section>

        <aside className="space-y-4">
          <KnownFacts facts={state.facts} busy={thinking} onChange={change} />
          <div className="flex flex-col items-start gap-3">
            {interview?.can_recommend && !visible && (
              <button
                type="button"
                className={primaryBtn}
                onClick={() => {
                  setShowSchemes(true);
                  requestAnimationFrame(() => results.current?.scrollIntoView({ block: "start" }));
                }}
              >
                {u("showSchemes")}
              </button>
            )}
            {saved.filter((p) => p.id !== profileId).map((p) => (
              <button key={p.id} type="button" onClick={() => useProfile(p.id)} disabled={thinking} className={secondaryBtn}>
                {u("useSaved")}{p.name && `: ${p.name}`}
              </button>
            ))}
            {messages.length > 1 && (
              <button type="button" disabled={thinking} onClick={() => restart({}, null)} className={plainBtn}>{u("startAgain")}</button>
            )}
          </div>
          <p className="text-ink-muted">{u("talkPrivacy")} {u("chatVoicePrivacy")}</p>
        </aside>
      </div>

      <div ref={results} className="scroll-mt-24 space-y-6">
        {visible && interview && (
          <>
            <Recommendations interview={interview} onOpenPlan={onOpenPlan} />
            <SaveAnswers interview={interview} profileId={profileId} />
          </>
        )}
      </div>
    </div>
  );
}

function stateOf({ facts, answers, skipped, pending }: InterviewState): InterviewState {
  return { facts, answers, skipped, pending };
}

function QuestionForm({ question, onChoose, onSkip }: {
  question: InterviewQuestion;
  onChoose: (value: InterviewValue, say: string, offered?: string[]) => void;
  onSkip: () => void;
}) {
  const { u } = useLanguage();
  const [picked, setPicked] = useState<string[]>([]);
  const [value, setValue] = useState("");
  const { field, kind, options } = question;
  const labels = (ids: string[]) => options.filter((o) => ids.includes(o.value)).map((o) => o.label).join(", ");
  const offered = field === "documents" ? options.map((o) => o.value) : undefined;
  const dropdown = kind === "select" || (kind === "choice" && options.length > MANY_OPTIONS);
  const buttons = kind === "boolean"
    ? [{ value: true, label: u("yes") }, { value: false, label: u("no") }]
    : kind === "choice" && !dropdown ? options : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === "multi") onChoose(picked, labels(picked) || u("noneOfThese"), offered);
    else if (dropdown) onChoose(value, labels([value]));
    else onChoose(Number(value), value);
  };

  return (
    <form onSubmit={submit} aria-label={question.text} className="space-y-3 border-t border-line bg-white p-4">
      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {buttons.map((o) => (
            <button key={String(o.value)} type="button" onClick={() => onChoose(o.value, o.label)} className={secondaryBtn}>{o.label}</button>
          ))}
        </div>
      )}
      {kind === "multi" && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">{question.text}</legend>
          {options.map((o) => (
            <label
              key={o.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-field px-4 py-2 has-checked:border-brand has-checked:bg-brand-soft"
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={picked.includes(o.value)}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, o.value] : p.filter((x) => x !== o.value)))}
              />
              {o.label}
            </label>
          ))}
        </fieldset>
      )}
      {dropdown && (
        <select required value={value} aria-label={question.text} onChange={(e) => setValue(e.target.value)} className={inputCls}>
          <option value="">{u("select")}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      {kind === "number" && (
        <input
          required
          type="number"
          inputMode="numeric"
          min={0}
          max={field === "exact_income" ? 50_000_000 : field === "age" ? 120 : 100}
          value={value}
          aria-label={question.text}
          onChange={(e) => setValue(e.target.value)}
          className={`${inputCls} max-w-56`}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {buttons.length === 0 && (
          <button type="submit" disabled={kind === "multi" && !picked.length && field !== "documents"} className={primaryBtn}>
            {kind === "multi" && !picked.length && field === "documents" ? u("noneOfThese") : u("continue")}
          </button>
        )}
        <button type="button" onClick={onSkip} className={plainBtn}>{u("skipQuestion")}</button>
      </div>
    </form>
  );
}

const BRACKET: Record<string, string> = {
  under_100k: "< ₹1,00,000",
  "100k_to_250k": "₹1,00,000 – ₹2,50,000",
  "250k_to_500k": "₹2,50,000 – ₹5,00,000",
  "500k_to_800k": "₹5,00,000 – ₹8,00,000",
  above_800k: "> ₹8,00,000",
};

function KnownFacts({ facts: f, busy, onChange }: {
  facts: CitizenFacts;
  busy: boolean;
  onChange: (fields: Array<keyof CitizenFacts>, question: string) => void;
}) {
  const { pick, t, u } = useLanguage();
  const names = (ids: string[], options: typeof META.occupations) =>
    ids.map((id) => options.find((o) => o.id === id)).flatMap((o) => (o ? [pick(o.label)] : [])).join(", ");
  const yesNo = (v?: boolean | null) => (v == null ? "" : u(v ? "yes" : "no"));
  const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  const have = Object.entries(f.documents ?? {}).filter(([, s]) => s === "available").map(([id]) => id);
  const rows: Array<[string, string, Array<keyof CitizenFacts>, string]> = [
    [t.profile.fields.age, f.age == null ? "" : String(f.age), ["age"], "age"],
    [u("state"), [f.district, f.state].filter(Boolean).join(", "), ["state", "district"], "state"],
    [u("occupation"), names(f.occupations ?? [], META.occupations), ["occupations"], "occupation"],
    [u("study"), [f.education_level && u(`el_${f.education_level}`), f.course].filter(Boolean).join(", "), ["education_level", "course", "course_year"], "education_level"],
    [u("wantedHelp"), (f.interests ?? []).map((x) => u(`tp_${x}` as UiKey)).join(", "), ["interests"], "interests"],
    [t.profile.fields.annualIncome,
      f.annual_income != null ? rupees(f.annual_income) : f.income_at_most != null ? `≤ ${rupees(f.income_at_most)}` : BRACKET[f.income_bracket ?? ""] ?? "",
      ["annual_income", "income_at_most", "income_bracket"], "annual_income"],
    [t.profile.fields.rationCard, f.ration_card ? u(`rc_${f.ration_card}`) : "", ["ration_card"], "ration_card"],
    [u("gender"), f.gender ? u(`g_${f.gender}`) : "", ["gender"], "gender"],
    [u("hasDisability"), yesNo(f.disability), ["disability"], "disability"],
    [u("taxPayer"), yesNo(f.income_tax_payer), ["income_tax_payer"], "income_tax_payer"],
    [u("docsHave"), names(have, META.document_types), ["documents"], "documents"],
  ];
  const known = rows.filter(([, value]) => value);
  if (!known.length) return null;
  return (
    <section className={card}>
      <h2 className="text-lg font-bold text-ink">{u("yourAnswers")}</h2>
      <dl className="divide-y divide-line">
        {known.map(([label, value, fields, question]) => (
          <div key={question} className="flex items-center justify-between gap-2 py-1.5">
            <div>
              <dt className="text-ink-muted">{label}</dt>
              <dd className="break-words font-medium text-ink">{value}</dd>
            </div>
            <button
              type="button"
              disabled={busy}
              aria-label={`${u("change")}: ${label}`}
              onClick={() => onChange(fields, question)}
              className="min-h-11 shrink-0 cursor-pointer px-2 font-semibold text-brand underline underline-offset-4 disabled:opacity-60"
            >
              {u("change")}
            </button>
          </div>
        ))}
      </dl>
    </section>
  );
}
