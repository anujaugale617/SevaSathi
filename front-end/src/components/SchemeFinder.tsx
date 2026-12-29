"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type {
  UniversalCitizenProfileInput,
  UniversalCitizenProfileRecord,
} from "@/types/profile";
import type {
  ConditionResult,
  EligibilityOutcome,
  MultiSchemeFinderResponse,
  SchemeDetail,
  SchemeListPayload,
} from "@/types/scheme";
import { FALLBACK_METADATA } from "@/lib/constants";
import {
  evaluateEligibility,
  fetchSchemes,
  listProfiles,
} from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { ArrowRightIcon, CheckCircleIcon, ShieldIcon } from "./Icons";

interface SyntheticPersona {
  id: string;
  label: string;
  summary: string;
  profile: UniversalCitizenProfileInput;
}

const SYNTHETIC_PERSONAS: SyntheticPersona[] = [
  {
    id: "farmer_demo",
    label: "Farmer (Age 38, Rural)",
    summary: "Farmers & Agri Workers · Income Rs. 1,40,000 · BPL",
    profile: {
      display_name: "Demo Farmer",
      preferred_language: "en",
      entry_mode: "citizen",
      age: 38,
      citizen_categories: ["farmers_agricultural_workers"],
      occupations: ["farmer"],
      location: { state: "Maharashtra", district: "Pune", area_type: "rural", pincode: "411001" },
      income: {
        annual_household_income_inr: 140000,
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
        senior_members_count: 1,
        has_person_with_disability_in_family: false,
        is_single_parent_household: false,
      },
      documents: [
        { document_id: "identity_proof", status: "available" },
        { document_id: "bank_passbook", status: "available" },
        { document_id: "land_record", status: "missing" },
      ],
      consent_acknowledged: true,
    },
  },
  {
    id: "woman_vendor",
    label: "Woman + Street Vendor (Age 28)",
    summary: "Women + Unorganised Workers · Urban · Rs. 1,20,000",
    profile: {
      display_name: "Demo Vendor",
      preferred_language: "en",
      entry_mode: "citizen",
      age: 28,
      citizen_categories: ["women", "unorganised_daily_wage_workers"],
      occupations: ["street_vendor", "homemaker"],
      location: { state: "Maharashtra", district: "Nagpur", area_type: "urban", pincode: "440001" },
      income: {
        annual_household_income_inr: 120000,
        income_bracket: "100k_to_250k",
        ration_card_type: "bpl",
        has_bpl_status: true,
        is_income_tax_payer: false,
      },
      family: {
        household_size: 3,
        marital_status: "married",
        dependents_count: 1,
        children_count: 1,
        senior_members_count: 0,
        has_person_with_disability_in_family: false,
        is_single_parent_household: false,
      },
      documents: [
        { document_id: "identity_proof", status: "available" },
        { document_id: "bank_passbook", status: "available" },
        { document_id: "worker_registration", status: "missing" },
      ],
      consent_acknowledged: true,
    },
  },
  {
    id: "senior_72",
    label: "Senior Citizen (Age 72, BPL)",
    summary: "Senior Citizens · Retired · Eligible for 60+ & 70+ checks",
    profile: {
      display_name: "Demo Senior",
      preferred_language: "en",
      entry_mode: "citizen",
      age: 72,
      citizen_categories: ["senior_citizens"],
      occupations: ["retired_pensioner"],
      location: { state: "Maharashtra", district: "Satara", area_type: "rural" },
      income: {
        annual_household_income_inr: 75000,
        income_bracket: "under_100k",
        ration_card_type: "bpl",
        has_bpl_status: true,
        is_income_tax_payer: false,
      },
      family: {
        household_size: 2,
        marital_status: "widowed",
        dependents_count: 0,
        children_count: 0,
        senior_members_count: 1,
        has_person_with_disability_in_family: false,
        is_single_parent_household: false,
      },
      documents: [
        { document_id: "identity_proof", status: "available" },
        { document_id: "age_or_birth_certificate", status: "available" },
        { document_id: "ration_card", status: "available" },
      ],
      consent_acknowledged: true,
    },
  },
  {
    id: "conflict_demo",
    label: "Conflicting Persona (Test)",
    summary: "Age 16 with Senior category + BPL checkbox mismatch",
    profile: {
      display_name: "Conflict Test",
      preferred_language: "en",
      entry_mode: "citizen",
      age: 16,
      citizen_categories: ["senior_citizens", "students_youth"],
      occupations: ["student"],
      location: { state: "Maharashtra", district: "Nashik", area_type: "urban" },
      income: {
        annual_household_income_inr: 650000,
        income_bracket: "under_100k",
        ration_card_type: "bpl",
        has_bpl_status: false,
        is_income_tax_payer: false,
      },
      family: {
        household_size: 3,
        marital_status: "single",
        dependents_count: 1,
        children_count: 1,
        senior_members_count: 0,
        has_person_with_disability_in_family: false,
        is_single_parent_household: false,
      },
      documents: [],
      consent_acknowledged: true,
    },
  },
];

function outcomeBadgeStyle(outcome: EligibilityOutcome): string {
  switch (outcome) {
    case "eligible":
      return "bg-[#E6F0ED] text-[#14534B] border-[#BBD6CF]";
    case "more_info_required":
      return "bg-[#FAEEDE] text-[#9A4E10] border-[#F2D9BF]";
    case "not_eligible":
      return "bg-[#FEF3F2] text-[#B42318] border-[#F3C1BC]";
  }
}

function conditionBadgeStyle(res: ConditionResult): string {
  switch (res) {
    case "PASS":
      return "bg-[#E6F0ED] text-[#14534B]";
    case "UNKNOWN":
      return "bg-[#FAEEDE] text-[#9A4E10]";
    case "FAIL":
      return "bg-[#FEF3F2] text-[#B42318]";
  }
}

export function SchemeFinder() {
  const { locale, pick } = useLanguage();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<"browse" | "finder">("browse");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [occupationFilter, setOccupationFilter] = useState("");

  const [catalogData, setCatalogData] = useState<SchemeListPayload | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [expandedSchemeId, setExpandedSchemeId] = useState<string | null>(null);

  // Finder state
  const [savedProfiles, setSavedProfiles] = useState<UniversalCitizenProfileRecord[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>("persona:farmer_demo");
  const [supplemental, setSupplemental] = useState<Record<string, boolean | number | string>>({});
  const [evaluation, setEvaluation] = useState<MultiSchemeFinderResponse | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | EligibilityOutcome>("all");
  const [onlyMatchingCats, setOnlyMatchingCats] = useState(true);

  const docLabelMap = new Map(
    FALLBACK_METADATA.document_types.map((d) => [d.id, pick(d.label)])
  );

  // Apply URL params (e.g. from saved profile card)
  useEffect(() => {
    const tParam = searchParams.get("tab");
    const pid = searchParams.get("profile_id");
    if (tParam === "finder" || pid) setTab("finder");
    if (pid) setSelectedSource(`saved:${pid}`);
  }, [searchParams]);

  // Load schemes for Browse tab
  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await fetchSchemes(
        {
          q: query,
          category: categoryFilter || undefined,
          occupation: occupationFilter || undefined,
        },
        locale
      );
      setCatalogData(data);
    } catch (err) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : "Start the FastAPI backend (port 8000) to browse verified schemes."
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, [query, categoryFilter, occupationFilter, locale]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Load saved Phase 1 profiles for Finder dropdown
  useEffect(() => {
    listProfiles(locale)
      .then(setSavedProfiles)
      .catch(() => {
        // Ignore offline error; personas still work once backend is up.
      });
  }, [locale]);

  const runEvaluation = useCallback(
    async (answersOverride?: Record<string, boolean | number | string>) => {
      setEvaluating(true);
      setEvalError(null);
      try {
        const answers = answersOverride ?? supplemental;
        const payload = selectedSource.startsWith("saved:")
          ? {
              profile_id: selectedSource.slice("saved:".length),
              include_non_matching_categories: !onlyMatchingCats,
              supplemental_answers: answers,
              preferred_language: locale,
            }
          : {
              profile:
                SYNTHETIC_PERSONAS.find(
                  (p) => `persona:${p.id}` === selectedSource
                )?.profile || SYNTHETIC_PERSONAS[0].profile,
              include_non_matching_categories: !onlyMatchingCats,
              supplemental_answers: answers,
              preferred_language: locale,
            };
        const res = await evaluateEligibility(payload, locale);
        setEvaluation(res);
      } catch (err) {
        setEvalError(
          err instanceof Error
            ? err.message
            : "Could not reach eligibility engine API (port 8000)."
        );
      } finally {
        setEvaluating(false);
      }
    },
    [selectedSource, onlyMatchingCats, supplemental, locale]
  );

  // Auto-run when switching to Finder tab or changing source profile
  useEffect(() => {
    if (tab === "finder") {
      runEvaluation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedSource, onlyMatchingCats, locale]);

  const handleSetAnswer = (key: string, value: boolean | number) => {
    setSupplemental((prev) => ({ ...prev, [key]: value }));
  };

  const renderSchemeMeta = (scheme: SchemeDetail) => (
    <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#F9F8F4] p-4 text-xs text-[#525C6E] sm:grid-cols-2">
      <div>
        <span className="block font-semibold text-[#121826]">Ministry / Department</span>
        <span>
          {scheme.ministry} — {scheme.department}
        </span>
      </div>
      <div>
        <span className="block font-semibold text-[#121826]">Jurisdiction</span>
        <span>{scheme.jurisdiction}</span>
      </div>
      <div>
        <span className="block font-semibold text-[#121826]">Source & Verification</span>
        <span>
          {scheme.verification_status} · Checked {scheme.last_verified_date}
        </span>
      </div>
      <div>
        <span className="block font-semibold text-[#121826]">Effective Date</span>
        <span>{scheme.effective_date || scheme.effective_date_note || "See official portal"}</span>
      </div>
      <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
        <a
          href={scheme.official_application_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[#14534B] underline-offset-2 hover:underline"
        >
          Official Portal <ArrowRightIcon className="h-3.5 w-3.5" />
        </a>
        <a
          href={scheme.source.primary_reference}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-[#525C6E] underline-offset-2 hover:text-[#121826] hover:underline"
        >
          myScheme Reference
        </a>
      </div>
    </div>
  );

  const visibleResults =
    evaluation?.results.filter((r) =>
      outcomeFilter === "all" ? true : r.outcome === outcomeFilter
    ) || [];

  return (
    <div className="space-y-6">
      {/* Honest Verification Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F2D9BF] bg-[#FDF6EE] px-4 py-3 text-xs leading-relaxed text-[#7A3F0E]">
        <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#C96A1E]" />
        <span>
          {catalogData?.catalog.verification_disclaimer ||
            "Scheme rules are summarized from public web pages of myScheme (myscheme.gov.in) and official government portals on 2026-12-28. This is NOT a live government API verification. Deterministic Python rules drive every eligibility result; AI never overrides Python."}
        </span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-[#E5E2D8] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab("browse")}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === "browse"
                ? "bg-[#14534B] text-white"
                : "text-[#525C6E] hover:text-[#121826]"
            }`}
          >
            Browse & Search ({catalogData?.count ?? "—"})
          </button>
          <button
            type="button"
            onClick={() => setTab("finder")}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === "finder"
                ? "bg-[#14534B] text-white"
                : "text-[#525C6E] hover:text-[#121826]"
            }`}
          >
            Multi-Scheme Finder
          </button>
        </div>

        <span className="rounded-full bg-[#E6F0ED] px-3 py-1 text-[11px] font-semibold text-[#14534B]">
          Deterministic Python Engine · No AI Override
        </span>
      </div>

      {/* TAB 1: BROWSE & SEARCH */}
      {tab === "browse" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E5E2D8] bg-white p-5 shadow-xs">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search schemes (e.g., PM-KISAN, pension, LPG, scholarship)..."
                className="w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none"
              >
                <option value="">All 7 citizen categories</option>
                {FALLBACK_METADATA.citizen_categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.label)}
                  </option>
                ))}
              </select>
              <select
                value={occupationFilter}
                onChange={(e) => setOccupationFilter(e.target.value)}
                className="w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none"
              >
                <option value="">All occupations</option>
                {FALLBACK_METADATA.occupations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {pick(o.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {catalogError && (
            <div className="rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-4 py-3 text-sm text-[#B42318]">
              {catalogError}
            </div>
          )}

          {loadingCatalog ? (
            <p className="text-sm text-[#525C6E]">Loading verified scheme catalog...</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(catalogData?.schemes || []).map((scheme) => {
                const isOpen = expandedSchemeId === scheme.id;
                return (
                  <article
                    key={scheme.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E5E2D8] bg-white p-5 transition-all hover:border-[#14534B]/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-[#EFF5F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#14534B]">
                          {scheme.short_name}
                        </span>
                        <span className="text-[11px] text-[#525C6E]">
                          Verified {scheme.last_verified_date}
                        </span>
                      </div>
                      <h2 className="mt-3 text-base font-semibold leading-snug text-[#121826]">
                        {pick(scheme.name)}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#525C6E]">
                        {pick(scheme.benefits)}
                      </p>

                      {isOpen && (
                        <div className="mt-4 space-y-3 border-t border-[#EFECE3] pt-4 text-xs">
                          <div>
                            <h3 className="font-semibold text-[#121826]">Required Documents</h3>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {scheme.required_documents.map((docId) => (
                                <span
                                  key={docId}
                                  className="rounded-full border border-[#E5E2D8] bg-[#F9F8F4] px-2.5 py-0.5 text-[#121826]"
                                >
                                  {docLabelMap.get(docId) || docId}
                                </span>
                              ))}
                            </div>
                            {scheme.document_notes && (
                              <p className="mt-1.5 text-[#525C6E]">{scheme.document_notes}</p>
                            )}
                          </div>

                          <div>
                            <h3 className="font-semibold text-[#121826]">Application Steps</h3>
                            <ol className="mt-1 list-decimal space-y-1 pl-4 text-[#525C6E]">
                              {scheme.application_steps.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ol>
                          </div>

                          {renderSchemeMeta(scheme)}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#EFECE3] pt-3">
                      <button
                        type="button"
                        onClick={() => setExpandedSchemeId(isOpen ? null : scheme.id)}
                        className="cursor-pointer text-xs font-semibold text-[#14534B] hover:underline"
                      >
                        {isOpen ? "Hide details" : "View rules, docs & source"}
                      </button>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/stark?scheme=${encodeURIComponent(scheme.id)}`}
                          className="text-xs font-semibold text-[#C96A1E] hover:underline"
                        >
                          STARK Blueprint
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setTab("finder");
                            runEvaluation();
                          }}
                          className="cursor-pointer text-xs font-medium text-[#525C6E] hover:text-[#121826]"
                        >
                          Check eligibility →
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MULTI-SCHEME FINDER */}
      {tab === "finder" && (
        <div className="space-y-5">
          {/* Control Bar */}
          <div className="rounded-2xl border border-[#E5E2D8] bg-white p-5 shadow-xs">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.5fr_auto_auto] md:items-end">
              <div>
                <label
                  htmlFor="profile-source"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#525C6E]"
                >
                  Select Citizen Profile or Synthetic Persona
                </label>
                <select
                  id="profile-source"
                  value={selectedSource}
                  onChange={(e) => {
                    setSupplemental({});
                    setSelectedSource(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none"
                >
                  {savedProfiles.length > 0 && (
                    <optgroup label="Saved Phase 1 Session Profiles">
                      {savedProfiles.map((p) => (
                        <option key={p.profile_id} value={`saved:${p.profile_id}`}>
                          {p.profile.display_name || p.profile_id} ({p.profile_id})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Built-in Synthetic Personas">
                    {SYNTHETIC_PERSONAS.map((p) => (
                      <option key={p.id} value={`persona:${p.id}`}>
                        {p.label} — {p.summary}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E2D8] px-3.5 py-2.5 text-xs font-medium text-[#121826]">
                <input
                  type="checkbox"
                  checked={onlyMatchingCats}
                  onChange={(e) => setOnlyMatchingCats(e.target.checked)}
                  className="h-4 w-4 accent-[#14534B]"
                />
                Focus on profile categories
              </label>

              <button
                type="button"
                onClick={() => runEvaluation()}
                disabled={evaluating}
                className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0E3D37] disabled:opacity-60"
              >
                {evaluating ? "Evaluating..." : "Run Eligibility Check"}
              </button>
            </div>
          </div>

          {evalError && (
            <div className="rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-4 py-3 text-sm text-[#B42318]">
              {evalError}
            </div>
          )}

          {evaluation && (
            <>
              {/* Outcome counts strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { id: "all", label: "Evaluated", count: evaluation.evaluated_count, tone: "text-[#121826]" },
                  { id: "eligible", label: "Eligible", count: evaluation.eligible_count, tone: "text-[#14534B]" },
                  { id: "more_info_required", label: "More Info Needed", count: evaluation.more_info_count, tone: "text-[#9A4E10]" },
                  { id: "not_eligible", label: "Not Eligible", count: evaluation.not_eligible_count, tone: "text-[#B42318]" },
                ].map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => setOutcomeFilter(tile.id as "all" | EligibilityOutcome)}
                    className={`cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                      outcomeFilter === tile.id
                        ? "border-[#14534B] bg-[#EFF5F3]"
                        : "border-[#E5E2D8] bg-white hover:border-[#14534B]/40"
                    }`}
                  >
                    <span className="block text-xs text-[#525C6E]">{tile.label}</span>
                    <span className={`mt-1 block text-2xl font-bold ${tile.tone}`}>
                      {tile.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Profile conflicts alert */}
              {evaluation.profile_conflicts.length > 0 && (
                <div className="rounded-2xl border border-[#F3C1BC] bg-[#FEF3F2] p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#B42318]">
                    Conflicting Profile Information Detected
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#8A1C13]">
                    {evaluation.profile_conflicts.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-[#8A1C13]">
                    Affected conditions are marked UNKNOWN (never silently PASS or FAIL) until resolved.
                  </p>
                </div>
              )}

              {/* Targeted Follow-Up Questions */}
              {evaluation.aggregated_follow_ups.length > 0 && (
                <div className="rounded-2xl border border-[#BBD6CF] bg-[#EFF5F3] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#14534B]">
                        Targeted Follow-Up Questions ({evaluation.aggregated_follow_ups.length})
                      </h3>
                      <p className="text-xs text-[#2B574F]">
                        Answer only what you know. Missing info stays UNKNOWN until confirmed.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => runEvaluation(supplemental)}
                      className="cursor-pointer rounded-full bg-[#14534B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0E3D37]"
                    >
                      Re-Evaluate Rules
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {evaluation.aggregated_follow_ups.map((fq) => {
                      const val = supplemental[fq.answer_key];
                      return (
                        <div
                          key={fq.answer_key}
                          className="flex flex-col gap-2 rounded-xl border border-[#D4E6E1] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#121826]">{fq.question}</p>
                            <p className="mt-0.5 text-[11px] text-[#525C6E]">
                              Unlocks: {fq.scheme_ids.join(", ")}
                            </p>
                          </div>
                          {fq.answer_type === "boolean" ? (
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSetAnswer(fq.answer_key, true)}
                                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${
                                  val === true
                                    ? "border-[#14534B] bg-[#14534B] text-white"
                                    : "border-[#D8D4C8] bg-white text-[#121826]"
                                }`}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAnswer(fq.answer_key, false)}
                                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${
                                  val === false
                                    ? "border-[#14534B] bg-[#14534B] text-white"
                                    : "border-[#D8D4C8] bg-white text-[#121826]"
                                }`}
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={val !== undefined ? String(val) : ""}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (!Number.isNaN(n)) handleSetAnswer(fq.answer_key, n);
                              }}
                              placeholder="0–100"
                              className="w-24 rounded-lg border border-[#D8D4C8] px-2.5 py-1.5 text-sm focus:border-[#14534B] focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Results list */}
              <div className="space-y-4">
                {visibleResults.map((res) => (
                  <article
                    key={res.scheme.id}
                    className="rounded-2xl border border-[#E5E2D8] bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#F9F8F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#525C6E]">
                            {res.scheme.short_name}
                          </span>
                          <span
                            className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${outcomeBadgeStyle(
                              res.outcome
                            )}`}
                          >
                            {res.outcome_label}
                          </span>
                        </div>
                        <h3 className="mt-2 text-lg font-semibold text-[#121826]">
                          {pick(res.scheme.name)}
                        </h3>
                        <p className="mt-1 text-sm text-[#525C6E]">
                          {pick(res.scheme.benefits)}
                        </p>
                      </div>

                      <div className="flex gap-2 text-center text-xs">
                        <div className="rounded-lg bg-[#E6F0ED] px-2.5 py-1.5">
                          <span className="block font-bold text-[#14534B]">{res.matched_count}</span>
                          <span className="text-[10px] text-[#14534B]">PASS</span>
                        </div>
                        <div className="rounded-lg bg-[#FAEEDE] px-2.5 py-1.5">
                          <span className="block font-bold text-[#9A4E10]">{res.unknown_count}</span>
                          <span className="text-[10px] text-[#9A4E10]">UNKNOWN</span>
                        </div>
                        <div className="rounded-lg bg-[#FEF3F2] px-2.5 py-1.5">
                          <span className="block font-bold text-[#B42318]">{res.failed_count}</span>
                          <span className="text-[10px] text-[#B42318]">FAIL</span>
                        </div>
                      </div>
                    </div>

                    {/* Conditions table */}
                    <div className="mt-4 divide-y divide-[#EFECE3] rounded-xl border border-[#E5E2D8]">
                      {res.conditions.map((c) => (
                        <div
                          key={c.rule_id}
                          className="flex flex-col gap-1.5 p-3 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${conditionBadgeStyle(
                                  c.result
                                )}`}
                              >
                                {c.result}
                              </span>
                              <span className="text-xs font-semibold text-[#121826]">
                                {c.label}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#525C6E]">{c.explanation}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#525C6E]">
                            Your value: <strong className="text-[#121826]">{c.actual}</strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Document readiness + source line */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525C6E]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[#14534B] font-medium">
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          {res.documents.available.length}/{res.documents.required.length} docs ready
                        </span>
                        {res.documents.missing.length > 0 && (
                          <span>Missing: {res.documents.missing.join(", ")}</span>
                        )}
                        {res.documents.expired.length > 0 && (
                          <span className="text-[#C96A1E]">
                            Expired: {res.documents.expired.join(", ")}
                          </span>
                        )}
                        {res.documents.mismatch.length > 0 && (
                          <span className="text-[#B42318]">
                            Mismatch: {res.documents.mismatch.join(", ")}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <Link
                          href={
                            selectedSource.startsWith("saved:")
                              ? `/stark?scheme=${encodeURIComponent(res.scheme.id)}&profile_id=${encodeURIComponent(selectedSource.slice("saved:".length))}`
                              : `/stark?scheme=${encodeURIComponent(res.scheme.id)}`
                          }
                          className="font-semibold text-[#C96A1E] hover:underline"
                        >
                          STARK Blueprint
                        </Link>
                        <Link
                          href={
                            selectedSource.startsWith("saved:")
                              ? `/readiness?scheme=${encodeURIComponent(res.scheme.id)}&profile_id=${encodeURIComponent(selectedSource.slice("saved:".length))}`
                              : `/readiness?scheme=${encodeURIComponent(res.scheme.id)}`
                          }
                          className="font-semibold text-[#14534B] hover:underline"
                        >
                          Readiness Report
                        </Link>
                        <span>Checked {res.scheme.last_verified_date}</span>
                        <a
                          href={res.scheme.official_application_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#14534B] hover:underline"
                        >
                          Official Portal →
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
