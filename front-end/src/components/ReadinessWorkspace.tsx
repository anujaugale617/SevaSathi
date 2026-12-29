"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  UniversalCitizenProfileInput,
  UniversalCitizenProfileRecord,
} from "@/types/profile";
import type { SchemeDetail } from "@/types/scheme";
import type {
  ApplicationReadinessReport,
  AssistedSessionCreatedResponse,
  ConsentScope,
  DeadlineItem,
  HelperMode,
} from "@/types/phase4";
import {
  createAssistedSession,
  downloadReadinessExport,
  fetchAssistedReadiness,
  fetchDeadlines,
  fetchReadinessReport,
  fetchSchemes,
  listProfiles,
  revokeAssistedSession,
} from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { CheckCircleIcon, ShieldIcon } from "./Icons";
import { VoiceAssistantBar } from "./VoiceAssistantBar";

const DEMO_PROFILE: UniversalCitizenProfileInput = {
  display_name: "Asha Demo",
  preferred_language: "en",
  entry_mode: "citizen",
  date_of_birth: "1995-04-12",
  citizen_categories: ["farmers_agricultural_workers", "women"],
  occupations: ["farmer"],
  location: {
    state: "Maharashtra",
    district: "Pune",
    area_type: "rural",
    pincode: "411001",
  },
  income: {
    annual_household_income_inr: 145000,
    income_bracket: "100k_to_250k",
    ration_card_type: "bpl",
    has_bpl_status: true,
    is_income_tax_payer: false,
  },
  family: {
    household_size: 4,
    marital_status: "married",
    dependents_count: 2,
    children_count: 1,
    senior_members_count: 0,
    has_person_with_disability_in_family: false,
    is_single_parent_household: false,
  },
  documents: [
    { document_id: "identity_proof", status: "available" },
    { document_id: "address_proof", status: "available" },
    { document_id: "bank_passbook", status: "available" },
    { document_id: "land_record", status: "missing" },
  ],
  consent_acknowledged: true,
};

function priorityStyle(priority: string) {
  switch (priority) {
    case "P0_blocker":
      return "bg-[#FEF3F2] text-[#B42318] border-[#F3C1BC]";
    case "P1_high":
      return "bg-[#FAEEDE] text-[#9A4E10] border-[#F2D9BF]";
    default:
      return "bg-[#E6F0ED] text-[#14534B] border-[#BBD6CF]";
  }
}

export function ReadinessWorkspace() {
  const { locale, pick } = useLanguage();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<"readiness" | "deadlines" | "assisted">("readiness");
  const [schemes, setSchemes] = useState<SchemeDetail[]>([]);
  const [profiles, setProfiles] = useState<UniversalCitizenProfileRecord[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<string>("demo");
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>("pm-kisan");

  const [report, setReport] = useState<ApplicationReadinessReport | null>(null);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Assisted Mode state
  const [helperMode, setHelperMode] = useState<HelperMode>("csc_operator");
  const [helperLabel, setHelperLabel] = useState("MH-CSC-DEMO-01");
  const [consentChecked, setConsentChecked] = useState(false);
  const [scopes, setScopes] = useState<ConsentScope[]>([
    "read_profile",
    "evaluate_eligibility",
    "view_readiness",
  ]);
  const [hours, setHours] = useState(2);
  const [assistedResult, setAssistedResult] = useState<AssistedSessionCreatedResponse | null>(null);
  const [assistedStatusMsg, setAssistedStatusMsg] = useState<string | null>(null);
  const [assistedError, setAssistedError] = useState<string | null>(null);
  const [restrictedPreview, setRestrictedPreview] = useState<ApplicationReadinessReport | null>(null);

  useEffect(() => {
    const sc = searchParams.get("scheme");
    const pid = searchParams.get("profile_id");
    const tParam = searchParams.get("tab");
    if (sc) setSelectedSchemeId(sc);
    if (pid) setSelectedProfile(`saved:${pid}`);
    if (tParam === "deadlines" || tParam === "assisted" || tParam === "readiness") {
      setTab(tParam);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchSchemes({}, locale)
      .then((res) => setSchemes(res.schemes))
      .catch(() => {});
    listProfiles(locale)
      .then(setProfiles)
      .catch(() => {});
    fetchDeadlines(locale)
      .then(setDeadlines)
      .catch(() => {});
  }, [locale]);

  const buildReq = useCallback(
    () =>
      selectedProfile.startsWith("saved:")
        ? {
            profile_id: selectedProfile.slice("saved:".length),
            scheme_id: selectedSchemeId,
            preferred_language: locale,
          }
        : {
            profile: DEMO_PROFILE,
            scheme_id: selectedSchemeId,
            preferred_language: locale,
          },
    [selectedProfile, selectedSchemeId, locale]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchReadinessReport(buildReq(), locale);
      setReport(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load readiness report.");
    } finally {
      setLoading(false);
    }
  }, [buildReq, locale]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format: "markdown" | "json") => {
    try {
      const text = await downloadReadinessExport(buildReq(), format, locale);
      const blob = new Blob([text], {
        type: format === "json" ? "application/json" : "text/markdown",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `seva-sathi-readiness-${selectedSchemeId}.${format === "json" ? "json" : "md"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Download failed.");
    }
  };

  const handleCreateAssisted = async () => {
    setAssistedError(null);
    setAssistedStatusMsg(null);
    setRestrictedPreview(null);
    if (!selectedProfile.startsWith("saved:")) {
      setAssistedError("Select a saved PostgreSQL Citizen Profile first (create one on /profile).");
      return;
    }
    if (!consentChecked) {
      setAssistedError("Citizen must explicitly grant consent before creating an assisted session.");
      return;
    }
    try {
      const created = await createAssistedSession(
        {
          profile_id: selectedProfile.slice("saved:".length),
          helper_mode: helperMode,
          helper_label: helperLabel.trim(),
          consent_granted: true,
          consent_scopes: scopes,
          expires_in_hours: hours,
        },
        locale
      );
      setAssistedResult(created);
      setAssistedStatusMsg("Assisted session created. One-time token shown below.");
    } catch (err) {
      setAssistedError(err instanceof Error ? err.message : "Could not create assisted session.");
    }
  };

  const handleVerifyAssistedRead = async () => {
    if (!assistedResult) return;
    setAssistedError(null);
    try {
      const summary = await fetchAssistedReadiness(
        assistedResult.session.session_id,
        selectedSchemeId,
        assistedResult.access_token,
        locale
      );
      setRestrictedPreview(summary.readiness);
      setAssistedStatusMsg("Restricted read-only readiness retrieved via X-Assisted-Token.");
    } catch (err) {
      setRestrictedPreview(null);
      setAssistedError(err instanceof Error ? err.message : "Access denied.");
    }
  };

  const handleRevoke = async () => {
    if (!assistedResult) return;
    try {
      const rev = await revokeAssistedSession(assistedResult.session.session_id, locale);
      setAssistedResult({ ...assistedResult, session: rev });
      setRestrictedPreview(null);
      setAssistedStatusMsg("Consent revoked immediately. Token is now invalid.");
    } catch (err) {
      setAssistedError(err instanceof Error ? err.message : "Revoke failed.");
    }
  };

  // Clear stale assisted-session display if citizen profile selector changes.
  useEffect(() => {
    setAssistedResult(null);
    setRestrictedPreview(null);
    setAssistedStatusMsg(null);
    setAssistedError(null);
  }, [selectedProfile]);

  const voiceSummaryText = report
    ? locale === "mr"
      ? `${pick(report.evaluation.scheme.name)}. सज्जता टप्पा: ${report.readiness_stage_label}. गुण: ${report.readiness_score} टक्के. पात्रता निकाल: ${report.evaluation.outcome_label}. ${
          report.prioritized_actions[0]?.title || ""
        }`
      : locale === "hi"
        ? `${pick(report.evaluation.scheme.name)}. तैयारी स्तर: ${report.readiness_stage_label}. स्कोर: ${report.readiness_score} प्रतिशत. पात्रता परिणाम: ${report.evaluation.outcome_label}. ${
            report.prioritized_actions[0]?.title || ""
          }`
        : `${pick(report.evaluation.scheme.name)}. Readiness stage: ${report.readiness_stage_label}. Score: ${report.readiness_score} percent. Eligibility outcome: ${report.evaluation.outcome_label}. ${
            report.prioritized_actions[0]?.title || ""
          }`
    : locale === "mr"
      ? "सेवा साथी अर्ज सज्जता कार्यक्षेत्र."
      : locale === "hi"
        ? "सेवा साथी आवेदन तैयारी कार्यक्षेत्र।"
        : "SEVA SATHI Application Readiness Workspace.";

  return (
    <div className="space-y-6">
      {/* Voice Assistance Bar */}
      <VoiceAssistantBar textToRead={voiceSummaryText} locale={locale} />

      {/* Section Tabs */}
      <div className="no-print flex flex-wrap gap-1.5">
        {[
          { id: "readiness", label: "Readiness Report & Export" },
          { id: "deadlines", label: `Verified Deadlines (${deadlines.length})` },
          { id: "assisted", label: "CSC / Family Assisted Mode" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as "readiness" | "deadlines" | "assisted")}
            className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-all ${
              tab === t.id
                ? "border-[#14534B] bg-[#14534B] text-white"
                : "border-[#E5E2D8] bg-white text-[#525C6E] hover:border-[#14534B]/40"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="no-print rounded-2xl border border-[#E5E2D8] bg-white p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <label htmlFor="r-profile" className="block text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
              Citizen Profile
            </label>
            <select
              id="r-profile"
              value={selectedProfile}
              onChange={(e) => setSelectedProfile(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="demo">Synthetic Demo Profile (Asha Demo)</option>
              {profiles.map((p) => (
                <option key={p.profile_id} value={`saved:${p.profile_id}`}>
                  {p.profile.display_name || p.profile_id} ({p.profile_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="r-scheme" className="block text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
              Target Scheme
            </label>
            <select
              id="r-scheme"
              value={selectedSchemeId}
              onChange={(e) => setSelectedSchemeId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm"
            >
              {schemes.length === 0 ? (
                <option value="pm-kisan">PM-KISAN</option>
              ) : (
                schemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.short_name} — {pick(s.name)}
                  </option>
                ))
              )}
            </select>
          </div>
          <button
            type="button"
            onClick={loadReport}
            disabled={loading}
            className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3D37] disabled:opacity-60"
          >
            {loading ? "Checking..." : "Refresh"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-4 py-3 text-sm text-[#B42318]">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: READINESS REPORT & EXPORT */}
      {tab === "readiness" && report && (
        <div className="space-y-5">
          {/* Export / Print Toolbar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E2D8] bg-[#EFF5F3] px-4 py-3">
            <span className="text-xs font-semibold text-[#14534B]">
              Download or print your complete application readiness checklist
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="cursor-pointer rounded-full bg-[#14534B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E3D37]"
              >
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport("markdown")}
                className="cursor-pointer rounded-full border border-[#14534B]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14534B]"
              >
                Download .MD
              </button>
              <button
                type="button"
                onClick={() => handleExport("json")}
                className="cursor-pointer rounded-full border border-[#14534B]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14534B]"
              >
                Download .JSON
              </button>
            </div>
          </div>

          {/* Printable Header Card */}
          <section className="print-card rounded-2xl border border-[#E5E2D8] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
                  SEVA SATHI · Application Readiness Report
                </span>
                <h2 className="mt-1 text-2xl font-bold text-[#121826]">
                  {pick(report.evaluation.scheme.name)}
                </h2>
                <p className="mt-1 text-xs text-[#525C6E]">
                  {report.evaluation.scheme.ministry} — {report.evaluation.scheme.department} · Verified{" "}
                  {report.evaluation.scheme.last_verified_date}
                </p>
              </div>
              <div className="text-right">
                <span className="block text-3xl font-bold text-[#14534B]">
                  {report.readiness_score}%
                </span>
                <span className="text-xs font-semibold text-[#525C6E]">
                  {report.readiness_stage_label}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-[#E6F0ED] px-3 py-1 font-semibold text-[#14534B]">
                Python Eligibility: {report.evaluation.outcome_label}
              </span>
              <span className="rounded-full bg-[#F9F8F4] px-3 py-1 font-medium text-[#525C6E]">
                Can Proceed: {report.can_proceed_to_apply ? "Yes" : "No (Resolve Blockers)"}
              </span>
              <span className="rounded-full bg-[#FDF6EE] px-3 py-1 font-medium text-[#9A4E10]">
                Deadline: {report.deadline.status.replaceAll("_", " ")}
              </span>
            </div>

            {/* Prioritized Actions */}
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-[#121826]">
                Prioritized Action Queue
              </h3>
              <div className="mt-2.5 space-y-2">
                {report.prioritized_actions.map((act) => (
                  <div
                    key={act.order}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${priorityStyle(act.priority)}`}
                  >
                    <div className="font-semibold">
                      {act.order}. [{act.priority.replace("_", " ")}] {act.title}
                    </div>
                    <div className="mt-0.5 opacity-90">{act.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Error Prevention Findings */}
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-[#121826]">
                Error Prevention Findings ({report.error_prevention_findings.length})
              </h3>
              {report.error_prevention_findings.length === 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#14534B]">
                  <CheckCircleIcon className="h-4 w-4" />
                  No missing info, conflicts, or prerequisite blockers detected.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs text-[#525C6E]">
                  {report.error_prevention_findings.map((f) => (
                    <li key={f.code} className="rounded-lg border border-[#E5E2D8] bg-[#F9F8F4] px-3 py-2">
                      <strong className={f.severity === "blocker" ? "text-[#B42318]" : "text-[#9A4E10]"}>
                        [{f.severity.toUpperCase()}] {f.code}:
                      </strong>{" "}
                      {f.message} — <em>Fix: {f.fix_suggestion}</em>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Official Source Footer */}
            <div className="mt-6 border-t border-[#EFECE3] pt-4 text-[11px] text-[#525C6E]">
              <p>
                Official Portal:{" "}
                <a
                  href={report.evaluation.scheme.official_application_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#14534B] hover:underline"
                >
                  {report.evaluation.scheme.official_application_url}
                </a>{" "}
                · Reference:{" "}
                <a
                  href={report.evaluation.scheme.source.primary_reference}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  myScheme
                </a>
              </p>
              <p className="mt-1">{report.verification_disclaimer}</p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: VERIFIED DEADLINES ONLY */}
      {tab === "deadlines" && (
        <section className="rounded-2xl border border-[#E5E2D8] bg-white p-6">
          <h2 className="text-base font-semibold text-[#121826]">
            Deadline Tracker (Verified, Dated Deadlines Only)
          </h2>
          <p className="mt-1 text-xs text-[#525C6E]">
            SEVA SATHI never invents cutoffs. Schemes without a verified fixed date are labeled rolling or require live portal verification.
          </p>
          <div className="mt-4 divide-y divide-[#EFECE3] rounded-xl border border-[#E5E2D8]">
            {deadlines.map((d) => (
              <div key={d.scheme_id} className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="text-sm font-semibold text-[#121826]">
                    {d.short_name} — {d.scheme_name}
                  </span>
                  <p className="mt-0.5 text-xs text-[#525C6E]">{d.deadline_note}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-[11px]">
                  <span className="rounded-full bg-[#EFECE3] px-2.5 py-0.5 font-semibold text-[#525C6E]">
                    {d.status.replaceAll("_", " ")}
                  </span>
                  <a
                    href={d.official_application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#14534B] hover:underline"
                  >
                    Portal →
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: CSC / FAMILY ASSISTED MODE */}
      {tab === "assisted" && (
        <section className="rounded-2xl border border-[#E5E2D8] bg-white p-6 space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#BBD6CF] bg-[#EFF5F3] p-4 text-xs text-[#1E4B44]">
            <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Consent-Scoped Restricted Access:</strong> Helpers receive a time-boxed, revocable, read-only token. Only its SHA-256 hash is stored in PostgreSQL — never plaintext tokens.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#121826]">Helper Role</label>
              <select
                value={helperMode}
                onChange={(e) => setHelperMode(e.target.value as HelperMode)}
                className="mt-1.5 w-full rounded-lg border border-[#D8D4C8] bg-white px-3 py-2 text-sm"
              >
                <option value="csc_operator">CSC Operator</option>
                <option value="family_member">Family Member</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#121826]">Operator Code / Label</label>
              <input
                type="text"
                value={helperLabel}
                onChange={(e) => setHelperLabel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D8D4C8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#121826]">Expiry (hours)</label>
              <input
                type="number"
                min={1}
                max={24}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value) || 2)}
                className="mt-1.5 w-full rounded-lg border border-[#D8D4C8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            {(["read_profile", "evaluate_eligibility", "view_readiness"] as ConsentScope[]).map((sc) => (
              <label key={sc} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D8D4C8] px-3 py-1.5">
                <input
                  type="checkbox"
                  checked={scopes.includes(sc)}
                  onChange={() =>
                    setScopes((prev) =>
                      prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]
                    )
                  }
                  className="accent-[#14534B]"
                />
                {sc}
              </label>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#121826]">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="h-4 w-4 accent-[#14534B]"
            />
            I confirm explicit citizen consent to grant temporary, revocable assisted access.
          </label>

          <button
            type="button"
            onClick={handleCreateAssisted}
            className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E3D37]"
          >
            Grant Assisted Session
          </button>

          {assistedError && (
            <p className="rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-3.5 py-2.5 text-xs text-[#B42318]">
              {assistedError}
            </p>
          )}
          {assistedStatusMsg && (
            <p className="rounded-xl border border-[#BBD6CF] bg-[#EFF5F3] px-3.5 py-2.5 text-xs text-[#14534B]">
              {assistedStatusMsg}
            </p>
          )}

          {assistedResult && (
            <div className="space-y-3 rounded-xl border border-[#E5E2D8] bg-[#F9F8F4] p-4 text-xs">
              <div>
                <strong>Session ID:</strong> <code>{assistedResult.session.session_id}</code> ·{" "}
                <strong>Active:</strong> {assistedResult.session.is_active ? "Yes" : "Revoked"}
              </div>
              <div>
                <strong>One-time Token:</strong>{" "}
                <code className="break-all rounded bg-white px-2 py-0.5 text-[#14534B]">
                  {assistedResult.access_token}
                </code>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleVerifyAssistedRead}
                  className="cursor-pointer rounded-full border border-[#14534B]/40 bg-white px-3.5 py-1.5 font-semibold text-[#14534B]"
                >
                  Test Restricted Read
                </button>
                <button
                  type="button"
                  onClick={handleRevoke}
                  className="cursor-pointer rounded-full border border-[#F3C1BC] bg-white px-3.5 py-1.5 font-semibold text-[#B42318]"
                >
                  Revoke Consent Now
                </button>
              </div>
              {restrictedPreview && (
                <div className="rounded-lg bg-white p-3">
                  Read-only access succeeded: <strong>{restrictedPreview.readiness_stage_label}</strong> (
                  {restrictedPreview.readiness_score}%)
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
