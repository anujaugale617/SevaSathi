"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import type { AssistedReadinessSummary } from "@/types/phase4";
import { fetchAssistedReadiness, fetchSchemes } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { useLoad } from "@/lib/useLoad";
import { Checklist } from "@/components/Checklist";
import { LoadError } from "@/components/LoadError";
import { CategoryNames, InfoTable } from "@/components/OfficialDocument";
import { SchemePicker } from "@/components/ProfilePicker";
import { Notice, PageIntro, card, inputCls, primaryBtn } from "@/components/ui";

export default function CscPage() {
  const { locale, u } = useLanguage();
  const [centre, setCentre] = useState("");
  const [session, setSession] = useState("");
  const [code, setCode] = useState("");
  const [schemeId, setSchemeId] = useState("pm-kisan");
  const [report, setReport] = useState<AssistedReadinessSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const catalog = useLoad(useCallback(() => fetchSchemes(locale), [locale]));

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      setReport(await fetchAssistedReadiness(session.trim(), schemeId, code.trim(), locale));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const params = new URLSearchParams({ mode: "csc_operator", ...(centre.trim() && { csc: centre.trim() }) });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("deskTitle")} lead={u("deskLead")} />
      <div className="no-print grid gap-6 lg:grid-cols-2">
        <section className={`${card} space-y-4`}>
          <h2 className="text-xl font-bold text-ink">{u("deskNew")}</h2>
          <p className="text-ink-muted">{u("deskNewBody")}</p>
          <label className="block font-semibold">
            {u("centreCode")}
            <input value={centre} maxLength={24} onChange={(e) => setCentre(e.target.value)} className={`${inputCls} font-normal`} />
          </label>
          <Link href={`/profile?${params}`} className={primaryBtn}>{u("buildProfile")}</Link>
        </section>
        <form onSubmit={open} className={`${card} space-y-4`} autoComplete="off">
          <h2 className="text-xl font-bold text-ink">{u("deskOpen")}</h2>
          <p className="text-ink-muted">{u("deskOpenBody")}</p>
          {catalog.error && <LoadError message={catalog.error} onRetry={catalog.reload} />}
          <label className="block font-semibold">
            {u("sessionCode")}
            <input required value={session} onChange={(e) => setSession(e.target.value)} className={`${inputCls} font-normal`} />
          </label>
          <label className="block font-semibold">
            {u("accessCode")}
            <input required value={code} onChange={(e) => setCode(e.target.value)} className={`${inputCls} font-normal`} />
          </label>
          <SchemePicker schemes={catalog.data?.schemes ?? []} value={schemeId} onChange={setSchemeId} />
          <button type="submit" disabled={busy} className={primaryBtn}>{u(busy ? "loading" : "open")}</button>
          {error && <div role="alert"><Notice tone="bad">{error}</Notice></div>}
        </form>
      </div>
      {report && (
        <div className="mt-6">
          <Checklist
            report={report.readiness}
            applicant={
              <InfoTable
                caption={u("docApplicant")}
                rows={[
                  [u("docName"), report.profile_alias || u("docNotGiven")],
                  [u("docCategory"), <CategoryNames key="c" ids={report.citizen_categories} />],
                ]}
              />
            }
          />
        </div>
      )}
    </div>
  );
}
