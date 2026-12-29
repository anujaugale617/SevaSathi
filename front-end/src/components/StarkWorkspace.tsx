"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type {
  LocaleCode,
  UniversalCitizenProfileInput,
  UniversalCitizenProfileRecord,
} from "@/types/profile";
import type { SchemeDetail } from "@/types/scheme";
import type {
  ChecklistItem,
  DocumentEvidenceEntry,
  ProvenanceType,
  StarkBlueprintResponse,
  StarkCapability,
  StarkStatusInfo,
  UploadValidationResponse,
} from "@/types/phase3";
import { FALLBACK_METADATA } from "@/lib/constants";
import {
  fetchSchemes,
  fetchStarkBlueprint,
  fetchStarkStatus,
  generateStarkAI,
  listProfiles,
  validateDocumentUpload,
} from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { CheckCircleIcon, ShieldIcon } from "./Icons";

const DEMO_PROFILE: UniversalCitizenProfileInput = {
  display_name: "Asha Demo",
  preferred_language: "en",
  entry_mode: "citizen",
  date_of_birth: "1995-04-12",
  citizen_categories: ["farmers_agricultural_workers", "women"],
  occupations: ["farmer", "daily_wage_worker"],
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

const CAPABILITY_TABS: Array<{ id: StarkCapability; label: string }> = [
  { id: "scheme_blueprint", label: "1. Scheme Blueprint" },
  { id: "document_guide", label: "2. Document Guide" },
  { id: "journey_map", label: "3. Journey Map" },
  { id: "language_translator", label: "4. Translator (EN/MR/HI)" },
  { id: "readiness_report", label: "5. Readiness Report" },
];

function provenanceBadge(p: ProvenanceType) {
  switch (p) {
    case "digitally_verified":
      return { text: "Digitally Verified", cls: "bg-[#E6F0ED] text-[#14534B]" };
    case "document_supported":
      return { text: "Document-Supported", cls: "bg-[#E8F1FA] text-[#1D4E89]" };
    case "self_reported":
      return { text: "Self-Reported", cls: "bg-[#FAEEDE] text-[#9A4E10]" };
    default:
      return { text: "Unknown", cls: "bg-[#EFECE3] text-[#525C6E]" };
  }
}

function statusPill(st: string) {
  switch (st) {
    case "available":
      return "bg-[#E6F0ED] text-[#14534B]";
    case "expired":
      return "bg-[#FAEEDE] text-[#9A4E10]";
    case "missing":
    case "mismatch":
      return "bg-[#FEF3F2] text-[#B42318]";
    default:
      return "bg-[#EFECE3] text-[#525C6E]";
  }
}

export function StarkWorkspace() {
  const { locale, pick } = useLanguage();
  const searchParams = useSearchParams();

  const [schemes, setSchemes] = useState<SchemeDetail[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<UniversalCitizenProfileRecord[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<string>("demo");
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>("pm-kisan");
  const [activeTab, setActiveTab] = useState<StarkCapability>("scheme_blueprint");

  const [starkStatus, setStarkStatus] = useState<StarkStatusInfo | null>(null);
  const [blueprint, setBlueprint] = useState<StarkBlueprintResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Gemini invocation state
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiTargetLang, setAiTargetLang] = useState<LocaleCode>(locale);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Optional mismatch simulation / consistency evidence entry
  const [sampleName, setSampleName] = useState("");
  const [sampleDob, setSampleDob] = useState("");
  const [sampleDistrict, setSampleDistrict] = useState("");
  const [sampleExpiry, setSampleExpiry] = useState("");
  const [acknowledgedIssues, setAcknowledgedIssues] = useState<Record<string, boolean>>({});

  // Safe file upload validation state
  const [uploadDocId, setUploadDocId] = useState("income_certificate");
  const [uploadResult, setUploadResult] = useState<UploadValidationResponse | null>(null);
  const [uploadHashes, setUploadHashes] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setAiTargetLang(locale);
  }, [locale]);

  useEffect(() => {
    const sc = searchParams.get("scheme");
    const pid = searchParams.get("profile_id");
    if (sc) setSelectedSchemeId(sc);
    if (pid) setSelectedProfile(`saved:${pid}`);
  }, [searchParams]);

  useEffect(() => {
    fetchStarkStatus(locale).then(setStarkStatus).catch(() => {});
    fetchSchemes({}, locale)
      .then((res) => setSchemes(res.schemes))
      .catch(() => {});
    listProfiles(locale)
      .then(setSavedProfiles)
      .catch(() => {});
  }, [locale]);

  const buildEvidence = useCallback((): DocumentEvidenceEntry[] => {
    const entries: DocumentEvidenceEntry[] = [];
    if (sampleName.trim() || sampleDob || sampleDistrict.trim() || sampleExpiry) {
      entries.push({
        document_id: "income_certificate",
        status: "available",
        provenance: "document_supported",
        holder_name: sampleName.trim() || null,
        date_of_birth: sampleDob || null,
        address_district: sampleDistrict.trim() || null,
        expiry_date: sampleExpiry || null,
      });
    }
    return entries;
  }, [sampleName, sampleDob, sampleDistrict, sampleExpiry]);

  const loadBlueprint = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const payload = selectedProfile.startsWith("saved:")
        ? {
            profile_id: selectedProfile.slice("saved:".length),
            scheme_id: selectedSchemeId,
            document_evidence: buildEvidence(),
            preferred_language: locale,
          }
        : {
            profile: DEMO_PROFILE,
            scheme_id: selectedSchemeId,
            document_evidence: buildEvidence(),
            preferred_language: locale,
          };
      const data = await fetchStarkBlueprint(payload, locale);
      setBlueprint(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not generate blueprint."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedProfile, selectedSchemeId, buildEvidence, locale]);

  useEffect(() => {
    loadBlueprint();
  }, [loadBlueprint]);

  const handleAskGemini = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiOutput(null);
    try {
      const res = await generateStarkAI(
        {
          capability: activeTab,
          scheme_id: selectedSchemeId,
          ...(selectedProfile.startsWith("saved:")
            ? { profile_id: selectedProfile.slice("saved:".length) }
            : { profile: DEMO_PROFILE }),
          document_evidence: buildEvidence(),
          target_language: aiTargetLang,
          user_question: aiQuestion.trim() || null,
        },
        aiTargetLang
      );
      if (res.text) setAiOutput(res.text);
      else setAiError(res.blocked_reason || res.error_detail || "No AI text returned.");
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Live Gemini generation is blocked (check GEMINI_API_KEY in back-end/.env)."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadResult(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = typeof reader.result === "string" ? reader.result : "";
        const res = await validateDocumentUpload(
          {
            document_id: uploadDocId,
            filename: file.name,
            content_type: file.type || "application/octet-stream",
            content_base64: resultStr,
            existing_hashes: uploadHashes,
          },
          locale
        );
        setUploadResult(res);
        if (res.valid && res.sha256 && !res.is_duplicate) {
          setUploadHashes((prev) => [...prev, res.sha256]);
        }
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : "Upload validation request failed."
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const renderChecklistGroup = (title: string, items: ChecklistItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
          {title}
        </h4>
        <div className="space-y-2">
          {items.map((item) => {
            const prov = provenanceBadge(item.provenance);
            return (
              <div
                key={item.document_id}
                className="rounded-xl border border-[#E5E2D8] bg-[#F9F8F4] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#121826]">
                    <span className="mr-1.5 font-mono text-xs text-[#C96A1E]">
                      #{item.preparation_step_order}
                    </span>
                    {item.label}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(item.status)}`}>
                      {item.status.replace("_", " ")}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${prov.cls}`}>
                      {prov.text}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-[#525C6E]">{item.preparation_tip}</p>
                {item.depends_on.length > 0 && (
                  <p className="mt-1 text-[11px] text-[#14534B]">
                    Prerequisite(s): {item.depends_on.join(", ")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Honest Gemini API Status Banner */}
      <div
        className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
          starkStatus?.configured
            ? "border-[#BBD6CF] bg-[#EFF5F3] text-[#1E4B44]"
            : "border-[#F2D9BF] bg-[#FDF6EE] text-[#7A3F0E]"
        }`}
      >
        <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <strong>
            {starkStatus?.configured
              ? `STARK AI Live Gemini Ready (${starkStatus.model})`
              : "STARK AI Live Gemini LLM: Blocked (GEMINI_API_KEY not configured)"}
          </strong>
          <span className="ml-1.5">
            {starkStatus?.configured
              ? "Python deterministic eligibility engine remains the sole authority; AI cannot override outcomes."
              : "No fake AI text is generated. All 5 structured Architect capabilities, Document Intelligence, and dependency checks work deterministically right now."}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-2xl border border-[#E5E2D8] bg-white p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <label htmlFor="stark-profile" className="block text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
              Citizen Profile
            </label>
            <select
              id="stark-profile"
              value={selectedProfile}
              onChange={(e) => setSelectedProfile(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none"
            >
              <option value="demo">Synthetic Demo Farmer/Woman (Asha Demo)</option>
              {savedProfiles.map((p) => (
                <option key={p.profile_id} value={`saved:${p.profile_id}`}>
                  {p.profile.display_name || p.profile_id} ({p.profile_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="stark-scheme" className="block text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
              Selected Scheme (14 Verified)
            </label>
            <select
              id="stark-scheme"
              value={selectedSchemeId}
              onChange={(e) => setSelectedSchemeId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none"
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
            onClick={loadBlueprint}
            disabled={loading}
            className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0E3D37] disabled:opacity-60"
          >
            {loading ? "Building..." : "Build Blueprint"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-4 py-3 text-sm text-[#B42318]">
          {errorMsg}
        </div>
      )}

      {blueprint && (
        <>
          {/* Locked Eligibility Authority Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E2D8] bg-white p-5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#525C6E]">
                Python Deterministic Eligibility Authority · AI Override Disabled
              </span>
              <h2 className="mt-1 text-xl font-bold text-[#121826]">
                {blueprint.scheme_blueprint.title}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${
                  blueprint.eligibility_outcome === "eligible"
                    ? "border-[#BBD6CF] bg-[#E6F0ED] text-[#14534B]"
                    : blueprint.eligibility_outcome === "more_info_required"
                      ? "border-[#F2D9BF] bg-[#FAEEDE] text-[#9A4E10]"
                      : "border-[#F3C1BC] bg-[#FEF3F2] text-[#B42318]"
                }`}
              >
                {blueprint.eligibility_outcome_label}
              </span>
              <span className="text-sm font-bold text-[#14534B]">
                {blueprint.readiness_report.document_readiness_score}% ready
              </span>
              <Link
                href={
                  selectedProfile.startsWith("saved:")
                    ? `/readiness?scheme=${encodeURIComponent(selectedSchemeId)}&profile_id=${encodeURIComponent(selectedProfile.slice("saved:".length))}`
                    : `/readiness?scheme=${encodeURIComponent(selectedSchemeId)}`
                }
                className="rounded-full bg-[#14534B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E3D37]"
              >
                Readiness & Export →
              </Link>
            </div>
          </div>

          {/* 5 Capability Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CAPABILITY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? "border-[#14534B] bg-[#14534B] text-white"
                    : "border-[#E5E2D8] bg-white text-[#525C6E] hover:border-[#14534B]/40"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Capability Content */}
          <section className="rounded-2xl border border-[#E5E2D8] bg-white p-6 shadow-xs">
            {activeTab === "scheme_blueprint" && (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-[#525C6E]">
                  {blueprint.scheme_blueprint.benefits}
                </p>
                <div className="divide-y divide-[#EFECE3] rounded-xl border border-[#E5E2D8]">
                  {blueprint.scheme_blueprint.conditions.map((c) => (
                    <div key={c.rule_id} className="flex flex-col gap-1 p-3 sm:flex-row sm:justify-between">
                      <div>
                        <span className={`mr-2 rounded px-2 py-0.5 text-[10px] font-bold ${
                          c.result === "PASS"
                            ? "bg-[#E6F0ED] text-[#14534B]"
                            : c.result === "UNKNOWN"
                              ? "bg-[#FAEEDE] text-[#9A4E10]"
                              : "bg-[#FEF3F2] text-[#B42318]"
                        }`}>
                          {c.result}
                        </span>
                        <span className="text-xs font-semibold text-[#121826]">{c.label}</span>
                        <p className="mt-0.5 text-xs text-[#525C6E]">{c.explanation}</p>
                      </div>
                      <span className="text-[11px] text-[#525C6E]">
                        Actual: <strong className="text-[#121826]">{c.actual}</strong>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-[#525C6E]">
                  Verified: {blueprint.scheme_blueprint.last_verified_date} ·{" "}
                  <a
                    href={blueprint.scheme_blueprint.official_application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#14534B] hover:underline"
                  >
                    Official Portal →
                  </a>
                </div>
              </div>
            )}

            {activeTab === "document_guide" && (
              <div className="space-y-5">
                {renderChecklistGroup("Scheme-Specific Documents", blueprint.document_guide.scheme_specific_documents)}
                {renderChecklistGroup("Occupation-Specific Documents", blueprint.document_guide.occupation_specific_documents)}
                {renderChecklistGroup("Common Prerequisite Documents", blueprint.document_guide.common_documents)}
              </div>
            )}

            {activeTab === "journey_map" && (
              <div className="space-y-3">
                {blueprint.journey_map.map((st) => (
                  <div
                    key={st.step}
                    className="flex items-start gap-3.5 rounded-xl border border-[#E5E2D8] bg-[#F9F8F4] p-4"
                  >
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      st.phase === "prepare_certificate"
                        ? "bg-[#FAEEDE] text-[#9A4E10]"
                        : "bg-[#14534B] text-white"
                    }`}>
                      {st.step}
                    </span>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#525C6E]">
                        {st.phase === "prepare_certificate" ? "Prerequisite Certificate" : "Official Application Step"}
                      </span>
                      <h4 className="text-sm font-semibold text-[#121826]">{st.title}</h4>
                      <p className="mt-0.5 text-xs text-[#525C6E]">{st.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "language_translator" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {(["en", "mr", "hi"] as LocaleCode[]).map((code) => {
                  const tr = blueprint.language_translator.verified_translations[code];
                  return (
                    <div key={code} className="rounded-xl border border-[#E5E2D8] bg-[#F9F8F4] p-4">
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#14534B]">
                        {code === "en" ? "English" : code === "mr" ? "मराठी" : "हिन्दी"}
                      </span>
                      <h4 className="mt-2 text-sm font-semibold text-[#121826]">{tr.name}</h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#525C6E]">{tr.benefits}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "readiness_report" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-[#F9F8F4] p-3">
                    <span className="block text-[11px] text-[#525C6E]">Docs Ready</span>
                    <span className="text-lg font-bold text-[#14534B]">
                      {blueprint.readiness_report.required_docs_ready}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F9F8F4] p-3">
                    <span className="block text-[11px] text-[#525C6E]">Open Issues</span>
                    <span className="text-lg font-bold text-[#9A4E10]">
                      {blueprint.readiness_report.open_issues_count}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F9F8F4] p-3">
                    <span className="block text-[11px] text-[#525C6E]">OCR Run</span>
                    <span className="text-sm font-semibold text-[#525C6E]">No (Not claimed)</span>
                  </div>
                  <div className="rounded-xl bg-[#F9F8F4] p-3">
                    <span className="block text-[11px] text-[#525C6E]">Live Govt Verify</span>
                    <span className="text-sm font-semibold text-[#525C6E]">No (Ref review)</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
                    Recommended Next Actions
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#121826]">
                    {blueprint.readiness_report.next_actions.map((act, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#14534B]" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {blueprint.document_intelligence.issues.length > 0 && (
                  <div className="space-y-2 border-t border-[#EFECE3] pt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#525C6E]">
                      Detected Issues & Citizen Review
                    </h4>
                    {blueprint.document_intelligence.issues.map((iss) => (
                      <div
                        key={iss.issue_id}
                        className="flex flex-col gap-2 rounded-xl border border-[#F2D9BF] bg-[#FDF6EE] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <span className="text-xs font-semibold text-[#9A4E10]">
                            [{iss.issue_type}] {iss.summary}
                          </span>
                          <p className="mt-0.5 text-xs text-[#7A3F0E]">{iss.details}</p>
                          <p className="mt-0.5 text-[11px] text-[#14534B]">
                            Fix: {iss.corrective_action}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAcknowledgedIssues((prev) => ({
                              ...prev,
                              [iss.issue_id]: !prev[iss.issue_id],
                            }))
                          }
                          className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold ${
                            acknowledgedIssues[iss.issue_id]
                              ? "border-[#14534B] bg-[#14534B] text-white"
                              : "border-[#D8D4C8] bg-white text-[#121826]"
                          }`}
                        >
                          {acknowledgedIssues[iss.issue_id] ? "Reviewed" : "Mark Reviewed"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Document Consistency Checker & Safe Upload Validator */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#E5E2D8] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#121826]">
                Consistency Checker (Name / DOB / Address / Expiry)
              </h3>
              <p className="mt-1 text-xs text-[#525C6E]">
                Enter sample Income Certificate details to test live mismatch detection against your profile.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  placeholder="Holder name on certificate"
                  className="rounded-lg border border-[#D8D4C8] px-3 py-2 text-xs focus:border-[#14534B] focus:outline-none"
                />
                <input
                  type="date"
                  value={sampleDob}
                  onChange={(e) => setSampleDob(e.target.value)}
                  className="rounded-lg border border-[#D8D4C8] px-3 py-2 text-xs focus:border-[#14534B] focus:outline-none"
                />
                <input
                  type="text"
                  value={sampleDistrict}
                  onChange={(e) => setSampleDistrict(e.target.value)}
                  placeholder="District on certificate"
                  className="rounded-lg border border-[#D8D4C8] px-3 py-2 text-xs focus:border-[#14534B] focus:outline-none"
                />
                <input
                  type="date"
                  value={sampleExpiry}
                  onChange={(e) => setSampleExpiry(e.target.value)}
                  placeholder="Expiry date"
                  className="rounded-lg border border-[#D8D4C8] px-3 py-2 text-xs focus:border-[#14534B] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={loadBlueprint}
                className="mt-3 cursor-pointer rounded-full border border-[#14534B]/40 px-4 py-1.5 text-xs font-semibold text-[#14534B] hover:bg-[#EFF5F3]"
              >
                Re-Check Consistency
              </button>
            </section>

            <section className="rounded-2xl border border-[#E5E2D8] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#121826]">
                Safe Upload Validator (PDF / JPG / PNG · max 2 MB)
              </h3>
              <p className="mt-1 text-xs text-[#525C6E]">
                Checks extension, MIME type, size, magic bytes & SHA-256 duplicates in memory. Files are NOT stored and NO OCR is run.
              </p>
              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <select
                  value={uploadDocId}
                  onChange={(e) => setUploadDocId(e.target.value)}
                  className="rounded-lg border border-[#D8D4C8] bg-white px-3 py-2 text-xs"
                >
                  {FALLBACK_METADATA.document_types.map((d) => (
                    <option key={d.id} value={d.id}>
                      {pick(d.label)}
                    </option>
                  ))}
                </select>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="text-xs text-[#525C6E] file:mr-2 file:rounded-full file:border-0 file:bg-[#EFF5F3] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#14534B]"
                />
              </div>
              {uploadError && (
                <p className="mt-2 text-xs text-[#B42318]">{uploadError}</p>
              )}
              {uploadResult && (
                <div className={`mt-3 rounded-xl border p-3 text-xs ${
                  uploadResult.valid
                    ? "border-[#BBD6CF] bg-[#EFF5F3] text-[#14534B]"
                    : "border-[#F3C1BC] bg-[#FEF3F2] text-[#B42318]"
                }`}>
                  <strong>{uploadResult.valid ? "Valid format" : "Rejected"}</strong>{" "}
                  · {uploadResult.detected_format} · {uploadResult.size_bytes} bytes
                  {uploadResult.is_duplicate && " · Duplicate detected!"}
                  {uploadResult.errors.map((err, idx) => (
                    <div key={idx}>• {err}</div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Optional Live Gemini Trigger Panel */}
          <section className="rounded-2xl border border-[#E5E2D8] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#121826]">
              Live Gemini Explanation (Active Tab: {activeTab.replace("_", " ")})
            </h3>
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <select
                value={aiTargetLang}
                onChange={(e) => setAiTargetLang(e.target.value as LocaleCode)}
                className="rounded-lg border border-[#D8D4C8] bg-white px-3 py-2 text-xs"
              >
                <option value="en">English</option>
                <option value="mr">मराठी (Marathi)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Optional plain-language question for STARK AI..."
                className="flex-1 rounded-lg border border-[#D8D4C8] px-3 py-2 text-xs focus:border-[#14534B] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAskGemini}
                disabled={aiLoading}
                className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E3D37] disabled:opacity-60"
              >
                {aiLoading ? "Calling Gemini..." : "Ask STARK AI"}
              </button>
            </div>
            {aiError && (
              <p className="mt-3 rounded-lg border border-[#F2D9BF] bg-[#FDF6EE] px-3 py-2 text-xs text-[#7A3F0E]">
                {aiError}
              </p>
            )}
            {aiOutput && (
              <div className="mt-3 whitespace-pre-wrap rounded-xl border border-[#BBD6CF] bg-[#EFF5F3] p-4 text-sm text-[#121826]">
                {aiOutput}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
