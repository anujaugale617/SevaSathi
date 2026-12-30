"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { AssistedSessionCreatedResponse, HelperMode } from "@/types/phase4";
import {
  createAssistedSession,
  fetchDeadlines,
  fetchReadinessReport,
  fetchSchemes,
  revokeAssistedSession,
} from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { answersFor } from "@/lib/profiles";
import { useLoad } from "@/lib/useLoad";
import { Checklist } from "./Checklist";
import { LoadError } from "./LoadError";
import { ApplicantInformationTable } from "./OfficialDocument";
import { ExampleNotice, ProfilePicker, SchemePicker, useProfileChoice } from "./ProfilePicker";
import { CatalogNote } from "./SchemeBrowser";
import { Loading, Notice, PortalLink, Tabs, card, inputCls, primaryBtn, secondaryBtn } from "./ui";

type Tab = "readiness" | "deadlines" | "assisted";

export function ReadinessWorkspace() {
  const { locale, u } = useLanguage();
  const params = useSearchParams();
  const { choice, setChoice, isExample, profileId, subject } = useProfileChoice();
  const [tab, setTab] = useState<Tab>("readiness");
  const [schemeId, setSchemeId] = useState(params.get("scheme") || "pm-kisan");
  const catalog = useLoad(useCallback(() => fetchSchemes(locale), [locale]));
  const report = useLoad(
    useCallback(
      () =>
        fetchReadinessReport(
          { ...subject, scheme_id: schemeId, supplemental_answers: answersFor(choice), preferred_language: locale },
          locale
        ),
      [subject, choice, schemeId, locale]
    )
  );

  return (
    <div className="space-y-6">
      <Tabs
        label={u("checklistTitle")}
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "readiness", label: u("checklistTitle") },
          { id: "deadlines", label: u("datesTab") },
          { id: "assisted", label: u("helperTab") },
        ]}
      />
      {tab === "deadlines" ? <Deadlines /> : (
        <>
          <div className={`no-print ${card} grid gap-4 md:grid-cols-2`}>
            <ProfilePicker choice={choice} onChange={setChoice} />
            {tab === "readiness" && (
              <SchemePicker schemes={catalog.data?.schemes ?? []} value={schemeId} onChange={setSchemeId} />
            )}
          </div>
          {tab === "assisted" ? <ShareAccess key={choice} profileId={profileId} /> : (
            <>
              {isExample && <ExampleNotice />}
              {report.error && <LoadError message={report.error} onRetry={report.reload} />}
              {report.loading && <Loading />}
              {report.data && (
                <>
                  {report.data.evaluation.follow_up_questions.length > 0 && (
                    <Link href={`/schemes?tab=finder&profile_id=${encodeURIComponent(choice)}`} className={`no-print ${secondaryBtn}`}>
                      {u("questionsTitle")}
                    </Link>
                  )}
                  <Checklist report={report.data} applicant={<ApplicantInformationTable subject={subject} />} />
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Deadlines() {
  const { locale, u } = useLanguage();
  const { data, error, reload } = useLoad(useCallback(() => fetchDeadlines(locale), [locale]));
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <section className={card}>
      <p className="text-ink-muted">{u("datesNote")}</p>
      <ul className="divide-y divide-line">
        {data.map((d) => (
          <li key={d.scheme_id} className="py-4">
            <h2 className="text-lg font-semibold text-ink">{d.scheme_name}</h2>
            <p className="font-medium text-brand">
              {u(d.status === "expired" ? "deadline_expired" : d.status)}
              {d.verified_deadline_date && ` (${d.verified_deadline_date})`}
            </p>
            <p><CatalogNote text={d.deadline_note} /></p>
            <PortalLink url={d.official_application_url} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ShareAccess({ profileId }: { profileId: string | null }) {
  const { locale, u } = useLanguage();
  const [mode, setMode] = useState<HelperMode>("csc_operator");
  const [label, setLabel] = useState("");
  const [hours, setHours] = useState(2);
  const [consent, setConsent] = useState(false);
  const [created, setCreated] = useState<AssistedSessionCreatedResponse | null>(null);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!profileId) return <Notice tone="warn">{u("helperNeedsProfile")}</Notice>;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      setCreated(
        await createAssistedSession(
          {
            profile_id: profileId,
            helper_mode: mode,
            helper_label: label.trim(),
            consent_granted: consent,
            consent_scopes: ["view_readiness"],
            expires_in_hours: hours,
          },
          locale
        )
      );
      setStopped(false);
    });
  };
  const stop = () =>
    run(async () => {
      await revokeAssistedSession(created!.session.session_id, profileId, locale);
      setCreated(null);
      setConsent(false);
      setStopped(true);
    });

  return (
    <section className={`${card} space-y-5`}>
      <p className="text-lg leading-relaxed text-ink">{u("helperBody")}</p>
      {created ? (
        <div className="space-y-4">
          <Notice>
            <p className="font-semibold">{u("helperCode")}</p>
            <dl className="mt-2 space-y-2">
              <div><dt>{u("sessionCode")}</dt><dd className="break-all font-mono text-ink">{created.session.session_id}</dd></div>
              <div><dt>{u("accessCode")}</dt><dd className="break-all font-mono text-ink">{created.access_token}</dd></div>
            </dl>
            <p className="mt-2">{u("helperUntil")}: {new Date(created.session.expires_at).toLocaleString(`${locale}-IN`)}</p>
          </Notice>
          <button type="button" onClick={stop} disabled={busy} className={primaryBtn}>{u("helperStop")}</button>
        </div>
      ) : (
        <form onSubmit={start} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block font-semibold">
              {u("helperWho")}
              <select value={mode} onChange={(e) => setMode(e.target.value as HelperMode)} className={`${inputCls} font-normal`}>
                <option value="csc_operator">{u("csc_operator")}</option>
                <option value="family_member">{u("family_member")}</option>
              </select>
            </label>
            <label className="block font-semibold">
              {u("helperName")}
              <input required minLength={2} maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} className={`${inputCls} font-normal`} />
            </label>
            <label className="block font-semibold">
              {u("hours")}
              <input required type="number" min={1} max={24} value={hours} onChange={(e) => setHours(Number(e.target.value))} className={`${inputCls} font-normal`} />
            </label>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            {u("helperConsent")}
          </label>
          <button type="submit" disabled={busy || !consent} className={primaryBtn}>{u("helperStart")}</button>
        </form>
      )}
      <div role="status">{stopped && <Notice>{u("helperStopped")}</Notice>}</div>
      {error && <div role="alert"><Notice tone="bad">{error}</Notice></div>}
    </section>
  );
}
