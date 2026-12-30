"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import type { EligibilityOutcome } from "@/types/scheme";
import { evaluateEligibility } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { answersFor, saveAnswers, type Answers } from "@/lib/profiles";
import { useLoad } from "@/lib/useLoad";
import { LoadError } from "./LoadError";
import { ExampleNotice, ProfilePicker, useProfileChoice } from "./ProfilePicker";
import { Notice, PortalLink, StatusBadge, Tabs, card, inputCls, primaryBtn, secondaryBtn } from "./ui";
import { StarkAILoader } from "./StarkAILoader";

const ORDER: EligibilityOutcome[] = ["eligible", "more_info_required", "not_eligible"];

export function EligibilityCheck({ schemeId, onClearScheme }: { schemeId: string | null; onClearScheme: () => void }) {
  const { choice, setChoice, isExample, subject } = useProfileChoice();
  return (
    <div className="space-y-6">
      <div className={card}><ProfilePicker choice={choice} onChange={setChoice} /></div>
      {/* A new profile or scheme starts with fresh answers and results. */}
      <Results key={`${choice}|${schemeId}`} choice={choice} isExample={isExample} subject={subject} schemeId={schemeId} onClearScheme={onClearScheme} />
    </div>
  );
}

function Results({ choice, isExample, subject, schemeId, onClearScheme }: Pick<
  ReturnType<typeof useProfileChoice>,
  "choice" | "isExample" | "subject"
> & { schemeId: string | null; onClearScheme: () => void }) {
  const { locale, pick, u } = useLanguage();
  const [onlyMine, setOnlyMine] = useState(true);
  const [show, setShow] = useState<"all" | EligibilityOutcome>("all");
  const [draft, setDraft] = useState<Answers>(() => answersFor(choice));
  const [answers, setAnswers] = useState(draft);

  const { data, error, reload, processing } = useLoad(
    useCallback(
      () =>
        evaluateEligibility(
          {
            ...subject,
            scheme_ids: schemeId ? [schemeId] : null,
            include_non_matching_categories: !onlyMine || Boolean(schemeId),
            supplemental_answers: answers,
            preferred_language: locale,
          },
          locale
        ),
      [subject, schemeId, onlyMine, answers, locale]
    ), "eligibility"
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    saveAnswers(choice, draft);
    setAnswers({ ...draft });
  };
  const answer = (key: string, value: boolean | number | undefined) =>
    setDraft((d) => {
      const next = { ...d };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });

  const results = (data?.results ?? [])
    .filter((r) => show === "all" || r.outcome === show)
    .sort((a, b) => ORDER.indexOf(a.outcome) - ORDER.indexOf(b.outcome));
  const query = (id: string) => `scheme=${encodeURIComponent(id)}&profile_id=${encodeURIComponent(choice)}`;

  return (
    <div className="space-y-6">
      {isExample && <ExampleNotice />}
      {schemeId ? (
        <button type="button" onClick={onClearScheme} className={secondaryBtn}>{u("seeAll")}</button>
      ) : (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-ink">
          <input type="checkbox" className="h-5 w-5 accent-brand" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
          {u("onlyMine")}
        </label>
      )}

      {error && <LoadError message={error} onRetry={reload} />}
      <StarkAILoader state={processing} />
      {data && (
        <>
          {data.profile_conflicts.length > 0 && (
            <Notice tone="warn"><strong>{u("conflictTitle")}</strong><p>{u("conflictBody")}</p></Notice>
          )}

          {data.aggregated_follow_ups.length > 0 && (
            <form onSubmit={submit} className={`${card} border-brand/40`}>
              <h2 className="text-xl font-bold text-ink">{u("questionsTitle")}</h2>
              <p className="text-ink-muted">{u("questionsHint")}</p>
              <div className="mt-4 divide-y divide-line">
                {data.aggregated_follow_ups.map((q) => (
                  <fieldset key={q.answer_key} className="py-4">
                    <legend className="float-left mb-2 w-full font-medium text-ink">{q.question}</legend>
                    {q.answer_type === "boolean" ? (
                      <div className="clear-both flex gap-3">
                        {[true, false].map((value) => (
                          <label
                            key={String(value)}
                            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-field px-5 has-checked:border-brand has-checked:bg-brand-soft"
                          >
                            <input
                              type="radio"
                              name={q.answer_key}
                              className="h-5 w-5 accent-brand"
                              checked={draft[q.answer_key] === value}
                              onChange={() => answer(q.answer_key, value)}
                            />
                            {u(value ? "yes" : "no")}
                          </label>
                        ))}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={q.question}
                        value={String(draft[q.answer_key] ?? "")}
                        onChange={(e) => answer(q.answer_key, e.target.value === "" ? undefined : Number(e.target.value))}
                        className={`${inputCls} clear-both max-w-32`}
                      />
                    )}
                  </fieldset>
                ))}
              </div>
              <button type="submit" className={primaryBtn}>{u("updateResults")}</button>
            </form>
          )}

          {!schemeId && (
            <Tabs
              label={u("tabCheck")}
              active={show}
              onChange={setShow}
              tabs={[
                { id: "all", label: `${u("all")} (${data.evaluated_count})` },
                { id: "eligible", label: `${u("eligible")} (${data.eligible_count})` },
                { id: "more_info_required", label: `${u("more_info_required")} (${data.more_info_count})` },
                { id: "not_eligible", label: `${u("not_eligible")} (${data.not_eligible_count})` },
              ]}
            />
          )}

          {results.length === 0 && <Notice tone="warn">{u("noResults")}</Notice>}
          {results.map((r) => (
            <article key={r.scheme.id} className={card}>
              <StatusBadge status={r.outcome} />
              <h2 className="mt-3 text-xl font-bold text-ink">{pick(r.scheme.name)}</h2>
              <p className="mt-1 text-lg leading-relaxed text-ink">{pick(r.scheme.benefits)}</p>
              <p className="mt-2 text-ink-muted">
                {u("docsReady")}: {r.documents.available.length}/{r.documents.required.length}
              </p>
              <details className="mt-3" open={Boolean(schemeId)}>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{u("seeWhy")}</summary>
                <ul className="divide-y divide-line border-t border-line">
                  {r.conditions.map((c) => (
                    <li key={c.rule_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-medium text-ink">{c.label}</p>
                        {locale === "en" && <p className="text-ink-muted">{c.explanation}</p>}
                      </div>
                      <StatusBadge status={c.result} />
                    </li>
                  ))}
                </ul>
              </details>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {r.outcome !== "not_eligible" && (
                  <Link href={`/readiness?${query(r.scheme.id)}`} className={primaryBtn}>{u("getChecklist")}</Link>
                )}
                <Link href={`/stark?tab=explain&${query(r.scheme.id)}`} className={secondaryBtn}>{u("understand")}</Link>
                <Link href={`/stark?tab=plan&${query(r.scheme.id)}`} className={secondaryBtn}>{u("openPlan")}</Link>
                <PortalLink url={r.scheme.official_application_url} />
              </div>
            </article>
          ))}
          <p className="text-ink-muted">{u("ruleNote")}</p>
        </>
      )}
    </div>
  );
}
