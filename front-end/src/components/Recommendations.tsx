"use client";

import React, { useCallback, useState } from "react";
import type { InterviewReply } from "@/types/interview";
import type { ConditionEvaluation, SchemeEvaluationResponse } from "@/types/scheme";
import { evaluateEligibility, fetchSchemes } from "@/lib/api";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { useLanguage } from "@/lib/LanguageContext";
import { toggleSavedScheme, useSavedSchemes } from "@/lib/starkSession";
import { useLoad } from "@/lib/useLoad";
import { CheckCircleIcon } from "./Icons";
import { LoadError } from "./LoadError";
import { CompareSchemes, MAX_COMPARE } from "./SchemeBrowser";
import { Notice, PortalLink, StatusBadge, card, primaryBtn, secondaryBtn } from "./ui";
import { StarkAILoader } from "./StarkAILoader";

const FIRST = 5;

/** Schemes in the order the rule engine gives. AI has no say in this list. */
export function Recommendations({ interview, onOpenPlan }: {
  interview: InterviewReply;
  onOpenPlan: (schemeId: string) => void;
}) {
  const { locale, pick, u } = useLanguage();
  const { facts, answers } = interview;
  const [all, setAll] = useState(false);
  const [compared, setCompared] = useState<string[]>([]);
  const catalog = useLoad(useCallback(() => fetchSchemes(locale), [locale]));
  const { data, error, reload, processing } = useLoad(
    useCallback(
      () => evaluateEligibility({ facts, supplemental_answers: answers, preferred_language: locale }, locale),
      [facts, answers, locale]
    ), "matching"
  );

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <StarkAILoader state={processing} />;

  const possible = data.results.filter((r) => r.outcome !== "not_eligible");
  const others = data.results.filter((r) => r.outcome === "not_eligible");
  const toggle = (id: string) => setCompared((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  return (
    <section aria-labelledby="rec-title" className="space-y-5">
      <StarkAILoader state={processing} />
      <div>
        <h2 id="rec-title" className="text-2xl font-bold text-ink">{u("recTitle")} ({possible.length})</h2>
        <p className="mt-1 text-ink-muted">{u("recOrder")}</p>
      </div>
      <Notice>{u("footNote")}</Notice>
      {facts.state !== "Maharashtra" && <Notice tone="warn">{u("noStateSchemes")}</Notice>}
      <CompareSchemes
        schemes={(catalog.data?.schemes ?? []).filter((s) => compared.includes(s.id))}
        onClear={() => setCompared([])}
      />
      {possible.length === 0 && <Notice tone="warn">{u("noResults")}</Notice>}
      {(all ? possible : possible.slice(0, FIRST)).map((r) => (
        <Recommendation
          key={r.scheme.id}
          result={r}
          compared={compared.includes(r.scheme.id)}
          compareFull={compared.length >= MAX_COMPARE}
          onCompare={() => toggle(r.scheme.id)}
          onOpenPlan={() => onOpenPlan(r.scheme.id)}
        />
      ))}
      {!all && possible.length > FIRST && (
        <button type="button" onClick={() => setAll(true)} className={secondaryBtn}>{u("showMore")} ({possible.length - FIRST})</button>
      )}
      {others.length > 0 && (
        <details className={card}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{u("notMatching")} ({others.length})</summary>
          <ul className="divide-y divide-line border-t border-line">
            {others.map((r) => (
              <li key={r.scheme.id} className="py-3">
                <p className="font-semibold text-ink">{pick(r.scheme.name)}</p>
                <p className="text-ink-muted">
                  {u("FAIL")}: {r.conditions.filter((c) => c.result === "FAIL").map((c) => c.label).join("; ")}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-ink-muted">{u("ruleNote")}</p>
    </section>
  );
}

export function SaveSchemeButton({ schemeId }: { schemeId: string }) {
  const { u } = useLanguage();
  const saved = useSavedSchemes().includes(schemeId);
  return (
    <button type="button" aria-pressed={saved} onClick={() => toggleSavedScheme(schemeId)} className={secondaryBtn}>
      {saved && <CheckCircleIcon />}
      {u(saved ? "savedScheme" : "saveScheme")}
    </button>
  );
}

/** Rule results, with the documents that prove an answer the citizen gave. */
export function ConditionList({ items }: { items: ConditionEvaluation[] }) {
  const { pick, u } = useLanguage();
  const documents = (ids: string[]) =>
    META.document_types.filter((d) => ids.includes(d.id)).map((d) => pick(d.label)).join(", ");
  return (
    <ul className="divide-y divide-line">
      {items.map((c) => (
        <li key={c.rule_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-medium text-ink">{c.label}</p>
            {c.verification === "NEEDS_VERIFICATION" && c.evidence_documents.length > 0 && (
              <p className="text-accent-ink">{u("needsProof")}: {documents(c.evidence_documents)}</p>
            )}
          </div>
          <StatusBadge status={c.result} />
        </li>
      ))}
    </ul>
  );
}

function Recommendation({ result: r, compared, compareFull, onCompare, onOpenPlan }: {
  result: SchemeEvaluationResponse;
  compared: boolean;
  compareFull: boolean;
  onCompare: () => void;
  onOpenPlan: () => void;
}) {
  const { pick, u } = useLanguage();
  const { scheme, documents } = r;
  const reasons = r.relevance?.factors.filter((f) => f.points > 0) ?? [];
  return (
    <article className={`${card} lift`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="max-w-2xl text-xl font-bold text-ink">{pick(scheme.name)}</h3>
        <StatusBadge status={r.outcome} />
      </div>
      <p className="mt-2 text-lg leading-relaxed text-ink">{pick(scheme.benefits)}</p>
      <p className="mt-2 text-ink">{r.explanation}</p>
      {scheme.verification_status !== "reference_verified" && (
        <p className="mt-1 font-medium text-accent-ink">{u("confirmFirst")}</p>
      )}
      {reasons.length > 0 && (
        <div className="mt-3">
          <p className="font-semibold text-ink">{u("whyListed")}</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {reasons.map((f) => (
              <li key={f.code} className="rounded-full bg-brand-soft px-3 py-1 text-base text-brand">{u(f.code)}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-ink-muted">{u("docsReady")}: {documents.available.length}/{documents.required.length}</p>
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{u("seeWhy")}</summary>
        <div className="border-t border-line"><ConditionList items={r.conditions} /></div>
      </details>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onOpenPlan} className={primaryBtn}>{u("openPlan")}</button>
        <SaveSchemeButton schemeId={scheme.id} />
        <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 font-medium text-ink">
          <input type="checkbox" className="h-5 w-5 accent-brand" checked={compared} disabled={!compared && compareFull} onChange={onCompare} />
          {u("compare")}
        </label>
        <PortalLink url={scheme.official_application_url} />
      </div>
    </article>
  );
}
