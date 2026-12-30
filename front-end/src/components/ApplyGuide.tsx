"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { fetchSchemes } from "@/lib/api";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { DOCUMENT_HELP } from "@/lib/documentHelp";
import { useLanguage } from "@/lib/LanguageContext";
import { useLoad } from "@/lib/useLoad";
import { ChatIcon } from "./Icons";
import { LoadError } from "./LoadError";
import {
  ApplicationProcedure,
  DocumentSection,
  ImportantInstructions,
  OfficialContactSection,
  OfficialDocument,
  RequiredDocumentsTable,
  SchemeInformationSection,
  useSchemeInfo,
} from "./OfficialDocument";
import { PersonPhoto } from "./PersonPhoto";
import { SchemePicker } from "./ProfilePicker";
import { ReadAloud } from "./ReadAloud";
import { CatalogNote } from "./SchemeBrowser";
import { Loading, PortalLink, card, plainBtn, primaryBtn, secondaryBtn } from "./ui";

const storageKey = (schemeId: string) => `seva-sathi-apply:${schemeId}`;

function readTicks(schemeId: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(schemeId)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Everything needed before the official form, on one page. Only ticks are saved, on this device. */
export function ApplyGuide() {
  const { locale, pick, u } = useLanguage();
  const schemeInfo = useSchemeInfo();
  const router = useRouter();
  const { data, error, reload } = useLoad(useCallback(() => fetchSchemes(locale), [locale]));
  const wanted = useSearchParams().get("scheme");
  const scheme = data?.schemes.find((s) => s.id === wanted) ?? data?.schemes[0];
  const id = scheme?.id;
  const [ticks, setTicks] = useState<string[]>([]);

  useEffect(() => {
    if (id) setTicks(readTicks(id));
  }, [id]);

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data || !scheme) return <Loading />;

  const save = (next: string[]) => {
    setTicks(next);
    try {
      if (next.length) localStorage.setItem(storageKey(scheme.id), JSON.stringify(next));
      else localStorage.removeItem(storageKey(scheme.id));
    } catch {
      // Ticks still work for this visit.
    }
  };
  const documents = scheme.required_documents.map((doc) => {
    const known = META.document_types.find((d) => d.id === doc);
    return { key: `doc:${doc}`, label: known ? pick(known.label) : doc, help: DOCUMENT_HELP[doc] };
  });
  const steps = scheme.application_steps.map((text, i) => ({ key: `step:${i}`, label: pick(text) }));
  const all = ["eligibility", ...documents.map((d) => d.key), ...steps.map((s) => s.key)];
  const done = all.filter((key) => ticks.includes(key)).length;
  const name = pick(scheme.name);

  const tick = (key: string) => ({
    checked: ticks.includes(key),
    onChange: (checked: boolean) => save(checked ? [...ticks, key] : ticks.filter((t) => t !== key)),
  });

  return (
    <div className="space-y-6">
      <div className="no-print max-w-xl">
        <SchemePicker
          schemes={data.schemes}
          value={scheme.id}
          onChange={(next) => router.replace(`/apply?scheme=${encodeURIComponent(next)}`, { scroll: false })}
        />
      </div>

      <section className={`no-print ${card} grid gap-5 sm:grid-cols-[14rem_1fr]`}>
        <PersonPhoto scheme={scheme.id} className="h-44 rounded-xl sm:h-full" sizes="(min-width: 640px) 224px, 100vw" />
        <div>
          <h2 className="text-2xl font-bold text-ink">{name}</h2>
          <p className="mt-2 text-lg leading-relaxed text-ink">{pick(scheme.benefits)}</p>
          <p role="status" className="mt-4 font-semibold text-brand">{u("ready")}: {done} / {all.length}</p>
          <div aria-hidden="true" className="mt-2 h-3 overflow-hidden rounded-full bg-line">
            <div
              className="h-full origin-left rounded-full bg-brand transition-transform duration-500 motion-reduce:transition-none"
              style={{ transform: `scaleX(${done / all.length})` }}
            />
          </div>
          <p className="mt-2 text-ink-muted">{u("ticksSaved")}</p>
          <div className="mt-4 flex flex-wrap items-start gap-3">
            <button type="button" onClick={() => window.print()} className={primaryBtn}>{u("print")}</button>
            <Link href={`/schemes?tab=finder&scheme=${scheme.id}`} className={secondaryBtn}>{u("checkThis")}</Link>
            <ReadAloud text={[name, u("documents"), ...documents.map((d) => d.label), u("howToApply"), ...steps.map((s) => s.label)].join("\n")} />
            {done > 0 && <button type="button" onClick={() => save([])} className={plainBtn}>{u("startAgain")}</button>}
          </div>
        </div>
      </section>

      <OfficialDocument category={u("docGuide")} scheme={schemeInfo(scheme)} reference={scheme.id}>
        <SchemeInformationSection scheme={schemeInfo(scheme)} />
        <DocumentSection title={u("conditions")}>
          <ApplicationProcedure
            caption={u("conditions")}
            column={u("docCondition")}
            steps={scheme.conditions.map((c, i) => ({ id: String(i), title: pick(c) }))}
          />
          <label className="doc-tick">
            <input type="checkbox" checked={tick("eligibility").checked} onChange={(e) => tick("eligibility").onChange(e.target.checked)} />
            {u("applyChecked")}
          </label>
        </DocumentSection>
        <DocumentSection title={u("docDocuments")}>
          <RequiredDocumentsTable
            items={documents.map((d) => ({
              id: d.key,
              label: d.label,
              required: true,
              status: ticks.includes(d.key) ? "available" : "not_declared",
              tick: tick(d.key),
              detail: d.help && (
                <>
                  <p>{pick(d.help.text)}</p>
                  {d.help.url && <PortalLink url={d.help.url} label={new URL(d.help.url).hostname.replace("www.", "")} />}
                </>
              ),
            }))}
          />
          {scheme.document_notes && <div className="doc-note"><CatalogNote text={scheme.document_notes} /></div>}
        </DocumentSection>
        <DocumentSection title={u("docProcedure")}>
          <ApplicationProcedure caption={u("docProcedure")} steps={steps.map((s) => ({ id: s.key, title: s.label, tick: tick(s.key) }))} />
        </DocumentSection>
        <ImportantInstructions items={[u("confirmNotice"), u("applySubmitBody"), u("afterApplyBody"), u("cscHelp")]} />
        <OfficialContactSection
          portal={scheme.official_application_url}
          guideline={scheme.source.guideline_url}
          helpline={scheme.source.helpline}
          deadline={{ note: scheme.deadline_note }}
        />
      </OfficialDocument>

      <div className="no-print flex flex-wrap items-center gap-3">
        <a href={scheme.official_application_url} target="_blank" rel="noopener noreferrer" className={primaryBtn}>
          {u("openPortal")}<span className="sr-only"> ({u("opensNew")})</span><span aria-hidden="true">↗</span>
        </a>
        <button type="button" onClick={() => window.dispatchEvent(new Event("open-stark-chat"))} className={secondaryBtn}>
          <ChatIcon />{u("askStark")}
        </button>
      </div>
    </div>
  );
}
