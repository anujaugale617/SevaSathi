"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ChecklistItem, StarkAIEnvelope, StarkBlueprintResponse, StarkCapability } from "@/types/phase3";
import { fetchSchemes, fetchStarkBlueprint, generateStarkAI } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { answersFor } from "@/lib/profiles";
import { STARK, useSavedSchemes, useStarkSession } from "@/lib/starkSession";
import { useLoad } from "@/lib/useLoad";
import { BlueprintView } from "./BlueprintView";
import { DocumentTools } from "./DocumentTools";
import { LoadError } from "./LoadError";
import { RequiredDocumentsTable } from "./OfficialDocument";
import { ExampleNotice, ProfilePicker, SchemePicker, useProfileChoice } from "./ProfilePicker";
import { ReadAloud } from "./ReadAloud";
import { StarkInterview } from "./StarkInterview";
import { StarkAILoader } from "./StarkAILoader";
import { useStarkAIState } from "@/lib/useStarkAIState";
import { Notice, PortalLink, StatusBadge, Tabs, card, inputCls, plainBtn, primaryBtn, secondaryBtn } from "./ui";

type Subject = ReturnType<typeof useProfileChoice>["subject"];

const CAPABILITIES: StarkCapability[] = [
  "scheme_blueprint",
  "document_guide",
  "journey_map",
  "language_translator",
  "readiness_report",
];

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <div className="mt-1 text-lg leading-relaxed text-ink">{children}</div>
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-1 pl-5">{items.map((text, i) => <li key={i}>{text}</li>)}</ul>;
}

const documentRows = (items: ChecklistItem[]) =>
  items.map((d) => ({ id: d.document_id, label: d.label, required: d.required_for_scheme, status: d.status, detail: d.preparation_tip }));

type Tab = "talk" | "plan" | "explain";

export function StarkWorkspace() {
  const { locale, pick, u } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();
  const { choice, isExample, subject } = useProfileChoice();
  const { interview } = useStarkSession();
  const savedSchemes = useSavedSchemes();
  const catalog = useLoad(useCallback(() => fetchSchemes(locale), [locale]));
  const schemes = catalog.data?.schemes ?? [];
  const schemeId = params.get("scheme") || "pm-kisan";
  const wanted = params.get("tab");
  const tab: Tab = wanted === "talk" || wanted === "plan" || wanted === "explain" ? wanted : params.get("scheme") ? "plan" : "talk";

  // The address holds the view, so Back returns to the conversation.
  const go = (next: { tab?: Tab; scheme?: string; profile_id?: string }, how: "push" | "replace" = "push") => {
    const query = new URLSearchParams({ tab, scheme: schemeId, profile_id: choice, ...next });
    router[how](`/stark?${query}`, { scroll: false });
  };
  const openPlan = (scheme: string, profile = choice) => {
    go({ tab: "plan", scheme, profile_id: profile });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-6">
      <Tabs
        label="STARK AI"
        active={tab}
        onChange={(id) => go({ tab: id })}
        tabs={[
          { id: "talk", label: u("talkTab") },
          { id: "plan", label: u("planTab") },
          { id: "explain", label: u("explainTab") },
        ]}
      />
      {tab === "talk" ? (
        <StarkInterview onOpenPlan={(id) => openPlan(id, STARK)} />
      ) : (
        <>
          {interview && (
            <button type="button" onClick={() => go({ tab: "talk" })} className={`no-print ${plainBtn}`}>← {u("backToTalk")}</button>
          )}
          <div className={`no-print ${card} grid gap-4 md:grid-cols-2`}>
            <SchemePicker schemes={schemes} value={schemeId} onChange={(scheme) => go({ scheme }, "replace")} />
            <ProfilePicker choice={choice} onChange={(profile_id) => go({ profile_id }, "replace")} />
          </div>
          {isExample && <ExampleNotice />}
          <SchemeView key={`${choice}|${schemeId}|${locale}`} tab={tab} schemeId={schemeId} choice={choice} subject={subject} />
        </>
      )}
      {tab !== "explain" && savedSchemes.length > 0 && (
        <section className={`no-print ${card}`}>
          <h2 className="text-lg font-bold text-ink">{u("savedSchemes")}</h2>
          <ul className="mt-2 flex flex-wrap gap-3">
            {schemes.filter((s) => savedSchemes.includes(s.id)).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => openPlan(s.id)} className={`${secondaryBtn} text-left`}>{pick(s.name)}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SchemeView({ tab, schemeId, choice, subject }: {
  tab: Tab;
  schemeId: string;
  choice: string;
  subject: Subject;
}) {
  const { locale } = useLanguage();
  const request = useMemo(
    () => ({ ...subject, scheme_id: schemeId, supplemental_answers: answersFor(choice), preferred_language: locale }),
    [subject, choice, schemeId, locale]
  );
  const { data, error, reload, processing } = useLoad(useCallback(() => fetchStarkBlueprint(request, locale), [request, locale]), "recommendations");
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <StarkAILoader state={processing} />;
  if (tab === "plan") return <><StarkAILoader state={processing} /><BlueprintView plan={data.application_blueprint} request={request} choice={choice} /></>;
  return (
    <>
      <StarkAILoader state={processing} />
      <Blueprint bp={data} subject={subject} choice={choice} />
      <DocumentTools subject={subject} schemeId={schemeId} />
    </>
  );
}

function Blueprint({ bp, subject, choice }: {
  bp: StarkBlueprintResponse;
  subject: Subject;
  choice: string;
}) {
  const { locale, u } = useLanguage();
  const [tab, setTab] = useState<StarkCapability>("scheme_blueprint");
  const [question, setQuestion] = useState("");
  const [ai, setAi] = useState<Partial<Record<StarkCapability, StarkAIEnvelope>>>({});
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const { state: processing, manager } = useStarkAIState();

  const scheme = bp.scheme_blueprint;
  const required = bp.document_intelligence.checklist.filter((d) => d.required_for_scheme);
  const steps = bp.journey_map.filter((s) => s.phase === "apply").map((s) => s.title);
  const sections = ai[tab]?.sections;

  const explain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manager.getSnapshot().active) return;
    const requestId = manager.begin("waiting");
    setBusy(true);
    setAiError(null);
    try {
      const reply = await generateStarkAI(
        {
          ...subject,
          capability: tab,
          scheme_id: scheme.scheme_id,
          supplemental_answers: answersFor(choice),
          target_language: locale,
          user_question: question.trim() || null,
        },
        locale
      );
      if (!manager.isCurrent(requestId)) return;
      setAi((prev) => ({ ...prev, [tab]: reply }));
      manager.complete(requestId);
    } catch (err) {
      if (!manager.isCurrent(requestId)) return;
      manager.fail(requestId);
      setAiError((err as Error).message);
    } finally {
      if (manager.getSnapshot().requestId === requestId) setBusy(false);
    }
  };

  const official = (
    <Part title={u("officialCheck")}>
      <p>{u("confirmNotice")}</p>
      <p className="text-base text-ink-muted">{u("lastChecked")}: {scheme.last_verified_date}</p>
      <PortalLink url={scheme.official_application_url} />
    </Part>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-ink">{scheme.title}</h2>
        <StatusBadge status={bp.eligibility_outcome} />
      </div>
      <Tabs
        label="STARK AI"
        active={tab}
        onChange={(id) => {
          setTab(id);
          setAiError(null);
        }}
        tabs={CAPABILITIES.map((id) => ({ id, label: u(id) }))}
      />

      <div className={`${card} space-y-6`}>
        {tab === "scheme_blueprint" && (
          <>
            <Part title={u("whatItMeans")}>{scheme.benefits}</Part>
            <Part title={u("whyMatters")}>
              <ul className="divide-y divide-line">
                {scheme.conditions.map((c) => (
                  <li key={c.rule_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:justify-between">
                    {c.label}
                    <StatusBadge status={c.result} />
                  </li>
                ))}
              </ul>
            </Part>
            <Part title={u("documents")}><Bullets items={required.map((d) => d.label)} /></Part>
            <Part title={u("actions")}><Bullets items={steps} /></Part>
          </>
        )}
        {tab === "document_guide" && (
          <Part title={u("documents")}><RequiredDocumentsTable items={documentRows(bp.document_intelligence.checklist)} /></Part>
        )}
        {tab === "journey_map" && (
          <Part title={u("actions")}>
            <ol className="space-y-4">
              {bp.journey_map.map((s) => (
                <li key={s.step} className="flex gap-4">
                  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">
                    {s.step}
                  </span>
                  <div>
                    <p className="text-base font-semibold text-ink-muted">{u(s.phase === "apply" ? "apply" : "getReady")}</p>
                    <p>{s.title}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Part>
        )}
        {tab === "language_translator" &&
          ([["en", "English"], ["hi", "हिन्दी"], ["mr", "मराठी"]] as const).map(([code, label]) => {
            const text = bp.language_translator.verified_translations[code];
            return (
              <Part key={code} title={label}>
                <div lang={code}>
                  <p className="font-semibold">{text.name}</p>
                  <p>{text.benefits}</p>
                </div>
              </Part>
            );
          })}
        {tab === "readiness_report" && (
          <>
            <Part title={u("whatItMeans")}>
              <p>{u("docsReady")}: {bp.readiness_report.required_docs_ready}</p>
            </Part>
            {scheme.follow_up_questions.length > 0 && (
              <Part title={u("questionsTitle")}><Bullets items={scheme.follow_up_questions.map((q) => q.question)} /></Part>
            )}
            <Part title={u("documents")}><RequiredDocumentsTable items={documentRows(required)} /></Part>
            <Part title={u("actions")}><Bullets items={steps} /></Part>
          </>
        )}
        {official}
        <p className="text-base text-ink-muted">{u("ruleNote")}</p>
      </div>

      <form onSubmit={explain} className={`${card} space-y-4`}>
        <label className="block font-semibold text-ink">
          {u("yourQuestion")}
          <input value={question} maxLength={400} onChange={(e) => setQuestion(e.target.value)} className={`${inputCls} font-normal`} />
        </label>
        <p className="text-ink-muted">{u("chatPrivacy")}</p>
        <button type="submit" disabled={busy} className={primaryBtn}>{u(busy ? "explaining" : "explainAi")}</button>
        <StarkAILoader state={processing} />
        <div aria-live="polite" className="space-y-5">
          {aiError && <Notice tone="warn"><p>{aiError}</p><p>{u("aiOff")}</p></Notice>}
          {sections && (
            <>
              <ReadAloud
                text={[sections.what_it_means, sections.why_it_matters, ...sections.required_documents, ...sections.recommended_actions].join("\n")}
              />
              <Part title={u("whatItMeans")}>{sections.what_it_means}</Part>
              <Part title={u("whyMatters")}>{sections.why_it_matters}</Part>
              {sections.required_documents.length > 0 && <Part title={u("documents")}><Bullets items={sections.required_documents} /></Part>}
              {sections.recommended_actions.length > 0 && <Part title={u("actions")}><Bullets items={sections.recommended_actions} /></Part>}
              {official}
              <p className="text-ink-muted">{u("aiNote")}</p>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
