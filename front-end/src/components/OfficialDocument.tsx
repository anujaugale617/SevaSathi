"use client";

import React, { useCallback, useState } from "react";
import type { ReadinessRequest, DeadlineStatus } from "@/types/phase4";
import type { DocumentStatus as DeclaredStatus } from "@/types/profile";
import type { ConditionEvaluation, EligibilityOutcome, SchemeSummary } from "@/types/scheme";
import type { CitizenFacts } from "@/types/interview";
import { fetchProfile } from "@/lib/api";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import type { UiKey } from "@/lib/i18n/ui";
import { useLanguage } from "@/lib/LanguageContext";
import { factsFromProfile } from "@/lib/profileForm";
import { useLoad } from "@/lib/useLoad";
import { BrandMark } from "./Icons";
import { CatalogNote } from "./SchemeBrowser";
import { StatusBadge } from "./ui";

/*
 * Shared layout for every SEVA SATHI document, on screen and on A4 paper.
 * These are preparation papers from an independent platform: never add seals,
 * emblems, signatures, certificate numbers or wording that suggests approval.
 */

// ---------------------------------------------------------------- Tables

export type InfoRow = [label: string, value: React.ReactNode];

/** Label and value pairs. Rows without a value are left out, never filled with a guess. */
export function InfoTable({ rows, caption }: { rows: InfoRow[]; caption: string }) {
  return (
    <table className="doc-table doc-info">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.filter(([, value]) => value != null && value !== "" && value !== false).map(([label, value]) => (
          <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** Numbered table. Explicit roles keep it a table for screen readers when it stacks on phones. */
function ListTable({ caption, columns, rows }: {
  caption: string;
  columns: string[];
  rows: Array<{ key: string; cells: React.ReactNode[] }>;
}) {
  const { u } = useLanguage();
  return (
    <table role="table" className="doc-table doc-list">
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col" className="doc-no">{u("docSerial")}</th>
          {columns.map((c) => <th key={c} role="columnheader" scope="col">{c}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(({ key, cells }, i) => (
          <tr key={key} role="row">
            <td role="cell" className="doc-no">{i + 1}</td>
            {cells.map((cell, c) => <td key={columns[c]} role="cell" data-label={columns[c]}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------- Frame

export function DocumentSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="doc-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function OfficialDocumentHeader({ title, category, rows }: { title: string; category: string; rows: InfoRow[] }) {
  const { t, u } = useLanguage();
  return (
    <header className="doc-header">
      <div className="doc-masthead">
        <BrandMark className="h-14 shrink-0" />
        <div>
          <p className="doc-brand">{t.brand.name}</p>
          <p className="doc-small">{u("docPlatform")}</p>
        </div>
        <p className="doc-category">{category}</p>
      </div>
      <h2>{title}</h2>
      <InfoTable caption={u("docParticulars")} rows={rows} />
    </header>
  );
}

export function OfficialDocumentFooter() {
  const { u } = useLanguage();
  return (
    <footer className="doc-footer">
      <p><strong>{u("docNotCertificate")}</strong></p>
      <p>{u("footNote")}</p>
    </footer>
  );
}

/** Text for a CSS string: quotes, escapes, tags and line breaks are dropped. */
const cssText = (text: string) => `"${text.replace(/["\\<>\r\n]/g, " ")}"`;

export function OfficialDocument({ category, scheme, reference, generatedAt, children }: {
  category: string;
  scheme: SchemeInfo;
  reference: string;
  generatedAt?: string;
  children: React.ReactNode;
}) {
  const { locale, t, u } = useLanguage();
  const [opened] = useState(() => new Date());
  const date = (generatedAt ? new Date(generatedAt) : opened)
    .toLocaleDateString(`${locale}-IN`, { day: "2-digit", month: "long", year: "numeric" });
  // Running header, footer and page numbers. Browsers without page margin boxes just skip them.
  const page = `@page {
    @top-left { content: ${cssText(`${t.brand.name} | ${category}`)}; }
    @top-right { content: ${cssText(reference)}; }
    @bottom-left { content: ${cssText(u("docNotCertificate"))}; }
    @bottom-right { content: ${cssText(`${u("docPage")} `)} counter(page) " / " counter(pages); }
  }`;
  return (
    <article className="official-document">
      <style>{page}</style>
      <OfficialDocumentHeader
        title={scheme.name}
        category={category}
        rows={[
          [u("docReference"), <span key="ref" lang="en">{reference}</span>],
          [u("docDate"), date],
          [u("department"), <span key="dep" lang="en">{scheme.department}</span>],
          [u("docMinistry"), <span key="min" lang="en">{scheme.ministry}</span>],
        ]}
      />
      {children}
      <OfficialDocumentFooter />
    </article>
  );
}

// ---------------------------------------------------------------- Status

type AdministrativeStatus = "available" | "pending" | "required" | "optional" | "needs_verification" | "not_applicable";

export function DocumentStatus({ status, detail }: { status: AdministrativeStatus; detail?: string }) {
  const { u } = useLanguage();
  return (
    <span className="doc-status-cell">
      <span className="doc-status" data-status={status}>{u(`st_${status}`)}</span>
      {detail && <span className="doc-small">{detail}</span>}
    </span>
  );
}

/** What the citizen declared, in administrative terms, with the plain reason beside it. */
export function DeclaredDocumentStatus({ status }: { status: DeclaredStatus | "not_declared" }) {
  const { u } = useLanguage();
  if (status === "available") return <DocumentStatus status="available" />;
  const review = status === "expired" || status === "mismatch";
  return <DocumentStatus status={review ? "needs_verification" : "pending"} detail={u(status)} />;
}

// ---------------------------------------------------------------- Applicant

function useFactRows() {
  const { locale, pick, t, u } = useLanguage();
  const f = t.profile.fields;
  return (facts: CitizenFacts): InfoRow[] => [
    [f.age, facts.age ?? null],
    [u("occupation"), [
      ...META.occupations.filter((o) => o.id !== "other" && facts.occupations?.includes(o.id)).map((o) => pick(o.label)),
      facts.custom_occupation,
    ].filter(Boolean).join(", ")],
    [f.district, facts.district],
    [f.state, facts.state],
    [f.annualIncome, facts.annual_income != null ? `₹${facts.annual_income.toLocaleString(`${locale}-IN`)}` : null],
    [f.rationCard, facts.ration_card ? u(`rc_${facts.ration_card}` as UiKey) : null],
    [f.householdSize, facts.household_size ?? null],
  ];
}

/** Applicant details from the saved profile, the answers given to STARK, or the labelled example. */
export function ApplicantInformationTable({ subject }: {
  subject: Pick<ReadinessRequest, "profile_id" | "profile" | "facts">;
}) {
  const { locale, u } = useLanguage();
  const factRows = useFactRows();
  const { profile_id: id, profile: given, facts } = subject;
  const { data, error, loading } = useLoad(
    useCallback(async () => (id ? (await fetchProfile(id, locale)).profile : null), [id, locale])
  );
  const profile = given ?? data;
  if (!profile && !facts) return <p>{loading ? u("loading") : error ?? u("docNoApplicant")}</p>;
  return (
    <>
      {given && <p className="doc-note"><strong>{u("docExample")}</strong></p>}
      <InfoTable
        caption={u("docApplicant")}
        rows={[
          [u("docName"), profile ? profile.display_name || u("docNotGiven") : u("docNotGiven")],
          ...(profile ? [[u("docCategory"), <CategoryNames key="c" ids={profile.citizen_categories} />] as InfoRow] : []),
          ...factRows(facts ?? factsFromProfile(profile!)),
        ]}
      />
      <p className="doc-small">{u("docSelfDeclared")}</p>
    </>
  );
}

export function CategoryNames({ ids }: { ids: string[] }) {
  const { pick } = useLanguage();
  return <>{META.citizen_categories.filter((c) => ids.includes(c.id)).map((c) => pick(c.label)).join(", ")}</>;
}

// ---------------------------------------------------------------- Scheme

export interface SchemeInfo {
  name: string;
  objective: string | null;
  benefits: string;
  department: string;
  ministry: string;
  level: string;
  states: string[];
  last_verified_date: string;
  verification_status: string;
  verification_note?: string | null;
}

export function useSchemeInfo() {
  const { pick } = useLanguage();
  return (s: SchemeSummary): SchemeInfo => ({
    ...s,
    name: pick(s.name),
    objective: s.objective && pick(s.objective),
    benefits: pick(s.benefits),
    verification_note: s.source.note,
  });
}

export function SchemeInformationSection({ scheme }: { scheme: SchemeInfo }) {
  const { u } = useLanguage();
  return (
    <DocumentSection title={u("docScheme")}>
      <InfoTable
        caption={u("docScheme")}
        rows={[
          [u("objective"), scheme.objective],
          [u("benefits"), scheme.benefits],
          [u("level"), scheme.level === "state" ? `${u("stateGovt")} (${scheme.states.join(", ")})` : u("central")],
          [u("lastChecked"), scheme.last_verified_date],
        ]}
      />
      {scheme.verification_status !== "reference_verified" && (
        <div className="doc-note">
          <strong>{u("confirmFirst")}</strong>
          {scheme.verification_note && <p><CatalogNote text={scheme.verification_note} /></p>}
        </div>
      )}
    </DocumentSection>
  );
}

// ---------------------------------------------------------------- Eligibility

const RESULT_ORDER = ["FAIL", "UNKNOWN", "PASS"];

/** The rule engine's result, condition by condition. Unmet conditions come first. */
export function EligibilityReport({ outcome, explanation, conditions, children }: {
  outcome: EligibilityOutcome;
  explanation: string;
  conditions: ConditionEvaluation[];
  children?: React.ReactNode;
}) {
  const { pick, u } = useLanguage();
  const proof = (ids: string[]) =>
    META.document_types.filter((d) => ids.includes(d.id)).map((d) => pick(d.label)).join(", ");
  const sorted = [...conditions].sort((a, b) => RESULT_ORDER.indexOf(a.result) - RESULT_ORDER.indexOf(b.result));
  return (
    <DocumentSection title={u("docEligibility")}>
      <InfoTable
        caption={u("docEligibility")}
        rows={[[u("docPreliminary"), <StatusBadge key="o" status={outcome} />], [u("docRemarks"), explanation]]}
      />
      <ListTable
        caption={u("docEligibility")}
        columns={[u("docCondition"), u("docResult"), u("docVerification")]}
        rows={sorted.map((c) => ({
          key: c.rule_id,
          cells: [
            c.label,
            <StatusBadge key="r" status={c.result} />,
            c.verification === "NEEDS_VERIFICATION" ? (
              <DocumentStatus
                key="v"
                status="needs_verification"
                detail={c.evidence_documents.length ? `${u("needsProof")}: ${proof(c.evidence_documents)}` : undefined}
              />
            ) : c.result === "PASS" ? <DocumentStatus key="v" status="not_applicable" /> : <DocumentStatus key="v" status="pending" />,
          ],
        }))}
      />
      {children}
      <p className="doc-small">{u("ruleNote")}</p>
    </DocumentSection>
  );
}

// ---------------------------------------------------------------- Documents and steps

export interface Tick {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A row title that is also the label of its tick box, when the page has tick boxes. */
function RowTitle({ tick, children }: { tick?: Tick; children: React.ReactNode }) {
  if (!tick) return <p className="font-semibold">{children}</p>;
  return (
    <label className="doc-tick">
      <input type="checkbox" checked={tick.checked} onChange={(e) => tick.onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export interface DocumentRow {
  id: string;
  label: string;
  required: boolean;
  status: DeclaredStatus | "not_declared";
  detail?: React.ReactNode;
  tick?: Tick;
}

export function RequiredDocumentsTable({ items }: { items: DocumentRow[] }) {
  const { u } = useLanguage();
  return (
    <>
      <ListTable
        caption={u("docDocuments")}
        columns={[u("document"), u("docRequirement"), u("docStatus")]}
        rows={items.map((d) => ({
          key: d.id,
          cells: [
            <React.Fragment key="d">
              <RowTitle tick={d.tick}>{d.label}</RowTitle>
              {d.detail && <div className="doc-small">{d.detail}</div>}
            </React.Fragment>,
            <DocumentStatus key="q" status={d.required ? "required" : "optional"} />,
            d.tick && d.status !== "available"
              ? <DocumentStatus key="s" status="pending" />
              : <DeclaredDocumentStatus key="s" status={d.status} />,
          ],
        }))}
      />
      <p className="doc-small">{u("docStatusNote")}</p>
    </>
  );
}

export function ApplicationProcedure({ caption, column, steps }: {
  caption: string;
  /** Heading of the text column; "Action" unless the rows are something else. */
  column?: string;
  steps: Array<{ id: string; title: string; detail?: React.ReactNode; tick?: Tick }>;
}) {
  const { u } = useLanguage();
  return (
    <ListTable
      caption={caption}
      columns={[column ?? u("docAction")]}
      rows={steps.map((s) => ({
        key: s.id,
        cells: [
          <React.Fragment key="s">
            <RowTitle tick={s.tick}>{s.title}</RowTitle>
            {s.detail && <div className="doc-small">{s.detail}</div>}
          </React.Fragment>,
        ],
      }))}
    />
  );
}

// ---------------------------------------------------------------- Instructions and contact

export function ImportantInstructions({ items }: { items: string[] }) {
  const { u } = useLanguage();
  return (
    <DocumentSection title={u("docInstructions")}>
      <ol className="doc-instructions">{items.map((text) => <li key={text}>{text}</li>)}</ol>
    </DocumentSection>
  );
}

const fullLink = (url: string) => (
  <a href={url} target="_blank" rel="noopener noreferrer" lang="en" className="doc-link">{url}</a>
);

/** Addresses are written out in full so that they still work on paper. */
export function OfficialContactSection({ portal, guideline, helpline, deadline, sources }: {
  portal: string;
  guideline?: string | null;
  helpline?: string | null;
  deadline?: { status?: DeadlineStatus; date?: string | null; note?: string | null };
  sources?: string[];
}) {
  const { u } = useLanguage();
  const status = deadline?.status;
  return (
    <DocumentSection title={u("docContact")}>
      <InfoTable
        caption={u("docContact")}
        rows={[
          [u("officialPortal"), fullLink(portal)],
          [u("guideline"), guideline && fullLink(guideline)],
          [u("helpline"), helpline && <a href={`tel:${helpline.replace(/-/g, "")}`} className="doc-link">{helpline}</a>],
          [u("dates"), deadline && (status || deadline.note) && (
            <>
              {status && <p>{u(status === "expired" ? "deadline_expired" : status)}{deadline.date && ` (${deadline.date})`}</p>}
              {deadline.note && <p><CatalogNote text={deadline.note} /></p>}
            </>
          )],
          [u("findCsc"), fullLink("https://locator.csccloud.in/")],
          [u("sources"), sources && sources.length > 0 && (
            <ul>{sources.map((s) => <li key={s}>{fullLink(s)}</li>)}</ul>
          )],
        ]}
      />
    </DocumentSection>
  );
}
