"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { SchemeDetail } from "@/types/scheme";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { fetchSchemes } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { useLoad } from "@/lib/useLoad";
import { LoadError } from "./LoadError";
import { PersonPhoto } from "./PersonPhoto";
import { Notice, PortalLink, card, inputCls, plainBtn, primaryBtn, secondaryBtn } from "./ui";
import { StarkAILoader } from "./StarkAILoader";

const NO_FILTERS = { q: "", category: "", occupation: "", state: "", level: "" };
export const MAX_COMPARE = 3;

function matches(s: SchemeDetail, f: typeof NO_FILTERS): boolean {
  if (f.category && !s.citizen_categories.includes(f.category)) return false;
  if (f.occupation && s.target_occupations.length && !s.target_occupations.includes(f.occupation)) return false;
  if (f.state && s.states.length && !s.states.includes(f.state)) return false;
  if (f.level && s.level !== f.level) return false;
  const text = [s.id, s.short_name, s.department, ...Object.values(s.name), ...Object.values(s.benefits)]
    .join(" ")
    .toLowerCase();
  return f.q.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

/** Notes from the catalog exist in English only; say so in other languages. */
export function CatalogNote({ text }: { text: string }) {
  const { locale, u } = useLanguage();
  return (
    <>
      <span lang="en">{text}</span>
      {locale !== "en" && <span className="block text-ink-muted">{u("englishNote")}</span>}
    </>
  );
}

function useDocumentNames() {
  const { pick } = useLanguage();
  return (s: SchemeDetail) =>
    s.required_documents.map((id) => {
      const doc = META.document_types.find((d) => d.id === id);
      return doc ? pick(doc.label) : id;
    });
}

const list = (items: string[], ordered = false) => {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={`mt-1 space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
      {items.map((text) => <li key={text}>{text}</li>)}
    </Tag>
  );
};

export function CompareSchemes({ schemes, onClear }: { schemes: SchemeDetail[]; onClear: () => void }) {
  const { pick, u } = useLanguage();
  const documentNames = useDocumentNames();
  if (!schemes.length) return null;
  return (
    <section className={card} aria-labelledby="compare-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="compare-title" className="text-xl font-bold text-ink">{u("compareTitle")}</h2>
        <button type="button" onClick={onClear} className={plainBtn}>{u("clear")}</button>
      </div>
      {schemes.length === 1 ? <p className="text-ink-muted">{u("compareHint")}</p> : (
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-labelledby="compare-title">
          <table className="w-full min-w-[40rem] text-left align-top">
            <thead>
              <tr>
                <td />
                {schemes.map((s) => <th key={s.id} scope="col" className="p-3 text-lg">{pick(s.name)}</th>)}
              </tr>
            </thead>
            <tbody className="[&_td]:p-3 [&_td]:align-top [&_th]:p-3 [&_th]:align-top [&_tr]:border-t [&_tr]:border-line">
              <tr><th scope="row">{u("benefits")}</th>{schemes.map((s) => <td key={s.id}>{pick(s.benefits)}</td>)}</tr>
              <tr><th scope="row">{u("conditions")}</th>{schemes.map((s) => <td key={s.id}>{list(s.conditions.map(pick))}</td>)}</tr>
              <tr><th scope="row">{u("documents")}</th>{schemes.map((s) => <td key={s.id}>{list(documentNames(s))}</td>)}</tr>
              <tr><th scope="row">{u("officialPortal")}</th>{schemes.map((s) => <td key={s.id}><PortalLink url={s.official_application_url} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function SchemeBrowser({ onCheck }: { onCheck: (schemeId: string) => void }) {
  const { locale, pick, u } = useLanguage();
  const wanted = useSearchParams().get("scheme");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [open, setOpen] = useState<string | null>(wanted);
  const [compared, setCompared] = useState<string[]>([]);
  const { data, error, reload, processing } = useLoad(useCallback(() => fetchSchemes(locale), [locale]), "searching");

  const found = useMemo(() => (data?.schemes ?? []).filter((s) => matches(s, filters)), [data, filters]);
  const comparing = (data?.schemes ?? []).filter((s) => compared.includes(s.id));
  const groupNames = (s: SchemeDetail) =>
    META.citizen_categories.filter((c) => s.citizen_categories.includes(c.id)).map((c) => pick(c.label)).join(", ");
  const documentNames = useDocumentNames();

  useEffect(() => {
    if (data && wanted) document.getElementById(`scheme-${wanted}`)?.scrollIntoView();
  }, [data, wanted]);

  const set = (patch: Partial<typeof NO_FILTERS>) => setFilters((f) => ({ ...f, ...patch }));
  const filter = (key: "category" | "occupation" | "state" | "level", label: string, any: string, options: Array<[string, string]>) => (
    <label className="block font-semibold text-ink">
      {label}
      <select value={filters[key]} onChange={(e) => set({ [key]: e.target.value })} className={`${inputCls} font-normal`}>
        <option value="">{any}</option>
        {options.map(([id, text]) => (
          <option key={id} value={id}>{text}</option>
        ))}
      </select>
    </label>
  );

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <StarkAILoader state={processing} />;

  return (
    <div className="space-y-6">
      <StarkAILoader state={processing} />
      <section className={`${card} grid gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
        <label className="block font-semibold text-ink sm:col-span-2 lg:col-span-1">
          {u("search")}
          <input
            type="search"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder={u("searchHint")}
            className={`${inputCls} font-normal`}
          />
        </label>
        {filter("category", u("forWhom"), u("everyone"), META.citizen_categories.map((c) => [c.id, pick(c.label)]))}
        {filter("occupation", u("occupation"), u("allOccupations"), META.occupations.filter((o) => o.id !== "other").map((o) => [o.id, pick(o.label)]))}
        {filter("state", u("state"), u("allStates"), META.states.map((s) => [s, s]))}
        {filter("level", u("level"), u("allLevels"), [["central", u("central")], ["state", u("stateGovt")]])}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-lg font-semibold text-ink">{u("schemesFound")}: {found.length}</p>
        {filters !== NO_FILTERS && (
          <button type="button" onClick={() => setFilters(NO_FILTERS)} className={plainBtn}>{u("clearFilters")}</button>
        )}
      </div>

      <CompareSchemes schemes={comparing} onClear={() => setCompared([])} />

      {found.length === 0 && (
        <Notice tone="warn">
          <p>{u("noSchemes")}</p>
          {(filters.level === "state" || filters.state) && <p className="mt-1">{u("noStateSchemes")}</p>}
        </Notice>
      )}

      <div className="space-y-5">
        {found.map((s) => {
          const isOpen = open === s.id;
          const isCompared = compared.includes(s.id);
          return (
            <article key={s.id} id={`scheme-${s.id}`} className={`${card} reveal scroll-mt-24`}>
              <div className="grid gap-5 sm:grid-cols-[13rem_1fr]">
              <PersonPhoto scheme={s.id} className="h-44 rounded-xl sm:h-full" sizes="(min-width: 640px) 208px, 100vw" />
              <div>
              <h2 className="text-xl font-bold text-ink">{pick(s.name)}</h2>
              <p className="mt-2 text-lg leading-relaxed text-ink">{pick(s.benefits)}</p>
              <dl className="mt-3 space-y-1 text-ink-muted">
                <div><dt className="inline font-semibold">{u("forWhom")}: </dt><dd className="inline">{groupNames(s)}</dd></div>
                <div>
                  <dt className="inline font-semibold">{u("level")}: </dt>
                  <dd className="inline">{s.level === "state" ? `${u("stateGovt")} (${s.states.join(", ")})` : u("central")}</dd>
                </div>
                <div><dt className="inline font-semibold">{u("lastChecked")}: </dt><dd className="inline">{s.last_verified_date}</dd></div>
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => onCheck(s.id)} className={primaryBtn}>{u("checkThis")}</button>
                <Link href={`/apply?scheme=${s.id}`} className={secondaryBtn}>{u("applyGuide")}</Link>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)} className={plainBtn}>
                  {isOpen ? u("hideDetails") : u("details")}
                </button>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 font-medium text-ink">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand"
                    checked={isCompared}
                    disabled={!isCompared && compared.length >= MAX_COMPARE}
                    onChange={() => setCompared((c) => (isCompared ? c.filter((id) => id !== s.id) : [...c, s.id]))}
                  />
                  {u("compare")}
                </label>
              </div>

              </div>
              </div>

              {isOpen && (
                <div className="animate-fade-up mt-5 grid gap-6 border-t border-line pt-5 leading-relaxed text-ink md:grid-cols-2">
                  <div><h3 className="font-bold">{u("conditions")}</h3>{list(s.conditions.map(pick))}</div>
                  <div><h3 className="font-bold">{u("documents")}</h3>{list(documentNames(s))}</div>
                  <div><h3 className="font-bold">{u("howToApply")}</h3>{list(s.application_steps.map(pick), true)}</div>
                  <div className="space-y-3">
                    {s.deadline_note && <div><h3 className="font-bold">{u("dates")}</h3><p><CatalogNote text={s.deadline_note} /></p></div>}
                    <div><h3 className="font-bold">{u("department")}</h3><p lang="en">{s.department}, {s.ministry}</p></div>
                    <PortalLink url={s.official_application_url} />
                  </div>
                  <div className="md:col-span-2">
                    <Notice tone={s.verification_status === "reference_verified" ? "good" : "warn"}>
                      <strong>{u(s.verification_status === "reference_verified" ? "verified" : "confirmFirst")}</strong>
                      {s.source.note && <p><CatalogNote text={s.source.note} /></p>}
                      <p>{u("confirmNotice")}</p>
                    </Notice>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
