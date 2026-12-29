"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  AreaType,
  DocumentStatus,
  EntryMode,
  IncomeBracket,
  MaritalStatus,
  PlatformMetadata,
  ProfileReadinessSummary,
  RationCardType,
  UniversalCitizenProfileInput,
} from "@/types/profile";
import { FALLBACK_METADATA } from "@/lib/constants";
import { createProfile, fetchMetadata, validateProfile } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { CategoryIcon, CheckCircleIcon, ShieldIcon } from "./Icons";
import { ProfileSummaryCard } from "./ProfileSummaryCard";

function computeAge(dob: string): number | null {
  if (!dob) return null;
  const parsed = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const m = now.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

function localReadiness(
  categories: string[],
  occupations: string[],
  age: number | null,
  state: string,
  district: string,
  hasIncome: boolean,
  householdSize: number,
  docs: Record<string, DocumentStatus>
): ProfileReadinessSummary {
  const values = Object.values(docs);
  const available = values.filter((v) => v === "available").length;
  const missing = values.filter((v) => v === "missing").length;
  const expired = values.filter((v) => v === "expired").length;
  const mismatch = values.filter((v) => v === "mismatch").length;

  let score = 0;
  if (age !== null) score += 18;
  if (state && district.trim().length >= 2) score += 18;
  if (categories.length > 0) score += 16;
  if (occupations.length > 0) score += 14;
  if (hasIncome) score += 14;
  if (householdSize >= 1) score += 8;
  if (values.length > 0) {
    const declaredRatio = Math.min(1, values.length / 6);
    const qualityRatio = available / values.length;
    score += Math.round(declaredRatio * 6 + qualityRatio * 6);
  }
  const warnings: string[] = [];
  if (age !== null && age < 18 && categories.includes("senior_citizens")) {
    warnings.push("Age is under 18 while 'Senior Citizens' is selected.");
  }
  if (age !== null && age >= 60 && categories.includes("children_adolescents")) {
    warnings.push("Age is 60+ while 'Children and Adolescents' is selected.");
  }
  if (values.length === 0) {
    warnings.push("No document statuses selected yet.");
  }
  if (expired > 0) warnings.push("Some documents are marked expired.");
  if (mismatch > 0) warnings.push("Some documents have mismatches.");

  const completion_percent = Math.max(0, Math.min(100, score));
  const readiness_stage =
    completion_percent >= 85 && expired === 0 && mismatch === 0 && available >= 3
      ? "application_ready"
      : completion_percent >= 50
        ? "in_progress"
        : "starter";

  return {
    completion_percent,
    documents_available: available,
    documents_missing: missing,
    documents_expired: expired,
    documents_mismatch: mismatch,
    readiness_stage,
    warnings,
  };
}

export function ProfileWizard() {
  const { locale, pick, t } = useLanguage();
  const searchParams = useSearchParams();

  const [metadata, setMetadata] = useState<PlatformMetadata>(FALLBACK_METADATA);
  const [step, setStep] = useState<number>(0);

  // Form state
  const [displayName, setDisplayName] = useState("");
  const [entryMode, setEntryMode] = useState<EntryMode>("citizen");
  const [cscCode, setCscCode] = useState("");
  const [dob, setDob] = useState("1995-04-12");
  const [age, setAge] = useState<string>("31");

  const [citizenCategories, setCitizenCategories] = useState<string[]>([]);
  const [occupations, setOccupations] = useState<string[]>([]);
  const [customOccupation, setCustomOccupation] = useState("");

  const [stateName, setStateName] = useState("Maharashtra");
  const [district, setDistrict] = useState("");
  const [subDistrict, setSubDistrict] = useState("");
  const [villageCity, setVillageCity] = useState("");
  const [areaType, setAreaType] = useState<AreaType>("rural");
  const [pincode, setPincode] = useState("");

  const [annualIncome, setAnnualIncome] = useState<string>("180000");
  const [incomeBracket, setIncomeBracket] = useState<IncomeBracket | "">("100k_to_250k");
  const [rationCard, setRationCard] = useState<RationCardType>("unknown");
  const [hasBpl, setHasBpl] = useState(false);
  const [isTaxPayer, setIsTaxPayer] = useState(false);

  const [householdSize, setHouseholdSize] = useState("4");
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>("prefer_not_to_say");
  const [dependentsCount, setDependentsCount] = useState("1");
  const [childrenCount, setChildrenCount] = useState("0");
  const [seniorCount, setSeniorCount] = useState("0");
  const [hasPwdFamily, setHasPwdFamily] = useState(false);
  const [isSingleParent, setIsSingleParent] = useState(false);

  const [docStatuses, setDocStatuses] = useState<Record<string, DocumentStatus>>({
    identity_proof: "available",
    address_proof: "available",
    income_certificate: "missing",
  });

  // API feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [serverReadiness, setServerReadiness] = useState<ProfileReadinessSummary | null>(null);
  const [savedProfileId, setSavedProfileId] = useState<string | null>(null);
  const [offlineFallback, setOfflineFallback] = useState(false);

  // Fetch canonical metadata from FastAPI backend
  useEffect(() => {
    let active = true;
    fetchMetadata(locale)
      .then((data) => {
        if (active) {
          setMetadata(data);
          setOfflineFallback(false);
        }
      })
      .catch(() => {
        if (active) setOfflineFallback(true);
      });
    return () => {
      active = false;
    };
  }, [locale]);

  // Apply URL query pre-selections (from Citizen / CSC / Landing cards)
  useEffect(() => {
    const preCat = searchParams.get("category");
    const preMode = searchParams.get("mode");
    const preCsc = searchParams.get("csc");
    if (
      preCat &&
      metadata.citizen_categories.some((c) => c.id === preCat)
    ) {
      setCitizenCategories((prev) => (prev.includes(preCat) ? prev : [...prev, preCat]));
    }
    if (preMode === "csc_operator") {
      setEntryMode("csc_operator");
    }
    if (preCsc) {
      setCscCode(preCsc);
    }
  }, [searchParams, metadata.citizen_categories]);

  const numericAge = dob ? computeAge(dob) : age ? Number(age) : null;
  const numericIncome = annualIncome.trim() ? Number(annualIncome) : null;

  const readiness = useMemo(() => {
    if (serverReadiness) return serverReadiness;
    return localReadiness(
      citizenCategories,
      occupations,
      numericAge,
      stateName,
      district,
      (numericIncome !== null && !Number.isNaN(numericIncome)) || Boolean(incomeBracket),
      Number(householdSize) || 1,
      docStatuses
    );
  }, [
    serverReadiness,
    citizenCategories,
    occupations,
    numericAge,
    stateName,
    district,
    numericIncome,
    incomeBracket,
    householdSize,
    docStatuses,
  ]);

  const clearServerSnapshot = () => {
    setServerReadiness(null);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const toggleCategory = (id: string) => {
    clearServerSnapshot();
    setCitizenCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleOccupation = (id: string) => {
    clearServerSnapshot();
    setOccupations((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const setDocStatus = (docId: string, status: DocumentStatus) => {
    clearServerSnapshot();
    setDocStatuses((prev) => ({ ...prev, [docId]: status }));
  };

  const buildPayload = (): UniversalCitizenProfileInput => {
    const documents = Object.entries(docStatuses).map(([document_id, status]) => ({
      document_id,
      status,
    }));

    return {
      display_name: displayName.trim() || null,
      preferred_language: locale,
      entry_mode: entryMode,
      csc_center_code: entryMode === "csc_operator" ? cscCode.trim() || null : null,
      date_of_birth: dob || null,
      age: numericAge,
      citizen_categories: citizenCategories,
      occupations,
      custom_occupation: occupations.includes("other") ? customOccupation.trim() || null : null,
      location: {
        state: stateName,
        district: district.trim(),
        sub_district: subDistrict.trim() || null,
        village_or_city: villageCity.trim() || null,
        area_type: areaType,
        pincode: pincode.trim() || null,
      },
      income: {
        annual_household_income_inr:
          numericIncome !== null && !Number.isNaN(numericIncome) ? numericIncome : null,
        income_bracket: (incomeBracket || null) as IncomeBracket | null,
        ration_card_type: rationCard,
        has_bpl_status: hasBpl,
        is_income_tax_payer: isTaxPayer,
      },
      family: {
        household_size: Number(householdSize) || 1,
        marital_status: maritalStatus,
        dependents_count: Number(dependentsCount) || 0,
        children_count: Number(childrenCount) || 0,
        senior_members_count: Number(seniorCount) || 0,
        has_person_with_disability_in_family: hasPwdFamily,
        is_single_parent_household: isSingleParent,
      },
      documents,
      consent_acknowledged: true,
    };
  };

  const validateClientBasics = (): string | null => {
    if (citizenCategories.length === 0) {
      setStep(1);
      return "Select at least one of the 7 citizen categories.";
    }
    if (occupations.length === 0) {
      setStep(1);
      return "Select at least one occupation.";
    }
    if (occupations.includes("other") && !customOccupation.trim()) {
      setStep(1);
      return "Please describe the custom occupation when 'Other' is selected.";
    }
    if (district.trim().length < 2) {
      setStep(2);
      return "Enter your district name (at least 2 characters).";
    }
    if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) {
      setStep(2);
      return "Pincode must be exactly 6 digits.";
    }
    return null;
  };

  const handleValidateApi = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const localErr = validateClientBasics();
    if (localErr) {
      setErrorMsg(localErr);
      return;
    }
    setSubmitting(true);
    try {
      const res = await validateProfile(buildPayload(), locale);
      setServerReadiness(res.data);
      setStatusMsg(res.message);
      setOfflineFallback(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Validation failed.";
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const localErr = validateClientBasics();
    if (localErr) {
      setErrorMsg(localErr);
      return;
    }
    setSubmitting(true);
    try {
      const res = await createProfile(buildPayload(), locale);
      setServerReadiness(res.data.readiness);
      setSavedProfileId(res.data.profile_id);
      setStatusMsg(res.message);
      setOfflineFallback(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save profile.";
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setDisplayName("");
    setCscCode("");
    setCitizenCategories([]);
    setOccupations([]);
    setCustomOccupation("");
    setDistrict("");
    setSubDistrict("");
    setVillageCity("");
    setPincode("");
    setSavedProfileId(null);
    clearServerSnapshot();
    setStep(0);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        {/* Privacy banner */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#BBD6CF] bg-[#EFF5F3] px-4 py-3 text-xs leading-relaxed text-[#214B44]">
          <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#14534B]" />
          <span>{t.profile.privacyBanner}</span>
        </div>

        {/* Stepper pills */}
        <div
          className="flex gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Profile Steps"
        >
          {t.profile.stepLabels.map((label, idx) => {
            const active = idx === step;
            const passed = idx < step;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStep(idx)}
                className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-2 text-xs font-medium transition-all ${
                  active
                    ? "border-[#14534B] bg-[#14534B] text-white shadow-xs"
                    : passed
                      ? "border-[#BBD6CF] bg-[#E6F0ED] text-[#14534B]"
                      : "border-[#E5E2D8] bg-white text-[#525C6E] hover:border-[#14534B]/40"
                }`}
              >
                <span className="mr-1.5 opacity-75">{idx + 1}.</span>
                {label}
              </button>
            );
          })}
        </div>

        {/* Card container */}
        <section className="rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-5 shadow-xs sm:p-7 animate-fade-up">
          {/* STEP 0: Identity & Age */}
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#121826]">
                  {t.profile.fields.entryMode}
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(["citizen", "csc_operator"] as EntryMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        clearServerSnapshot();
                        setEntryMode(m);
                      }}
                      className={`cursor-pointer rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all ${
                        entryMode === m
                          ? "border-[#14534B] bg-[#EFF5F3] text-[#14534B]"
                          : "border-[#E5E2D8] bg-white text-[#525C6E] hover:border-[#14534B]/40"
                      }`}
                    >
                      {m === "citizen"
                        ? t.profile.fields.entryCitizen
                        : t.profile.fields.entryCsc}
                    </button>
                  ))}
                </div>
              </div>

              {entryMode === "csc_operator" && (
                <div>
                  <label
                    htmlFor="csc-code"
                    className="block text-sm font-medium text-[#121826]"
                  >
                    {t.profile.fields.cscCode}
                  </label>
                  <input
                    id="csc-code"
                    type="text"
                    value={cscCode}
                    onChange={(e) => setCscCode(e.target.value)}
                    placeholder="MH-PUNE-104"
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#121826] focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="display-name"
                  className="block text-sm font-medium text-[#121826]"
                >
                  {t.profile.fields.displayName}
                </label>
                <input
                  id="display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Asha Demo"
                  className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#121826] focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                />
                <p className="mt-1 text-xs text-[#525C6E]">
                  {t.profile.fields.displayNameHint}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="dob"
                    className="block text-sm font-medium text-[#121826]"
                  >
                    {t.profile.fields.dob}
                  </label>
                  <input
                    id="dob"
                    type="date"
                    value={dob}
                    max={new Date().toISOString().split("T")[0]}
                    onChange={(e) => {
                      clearServerSnapshot();
                      setDob(e.target.value);
                      const derived = computeAge(e.target.value);
                      if (derived !== null) setAge(String(derived));
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#121826] focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="age"
                    className="block text-sm font-medium text-[#121826]"
                  >
                    {t.profile.fields.age}
                  </label>
                  <input
                    id="age"
                    type="number"
                    min={0}
                    max={120}
                    value={age}
                    onChange={(e) => {
                      clearServerSnapshot();
                      setAge(e.target.value);
                      setDob("");
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#121826] focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                  <p className="mt-1 text-xs text-[#525C6E]">
                    {t.profile.fields.ageDerivedHint}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: Citizen Categories (Exact 7) & Multiple Occupations */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-[#121826]">
                  {t.profile.fields.categoriesLabel}
                </h3>
                <p className="mt-0.5 text-xs text-[#525C6E]">
                  {t.profile.fields.categoriesHint}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {metadata.citizen_categories.map((cat) => {
                    const selected = citizenCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        aria-pressed={selected}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                          selected
                            ? "border-[#14534B] bg-[#EFF5F3] text-[#14534B]"
                            : "border-[#E5E2D8] bg-white text-[#121826] hover:border-[#14534B]/40"
                        }`}
                      >
                        <span
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? "bg-[#14534B] text-white"
                              : "bg-[#F9F8F4] text-[#525C6E]"
                          }`}
                        >
                          <CategoryIcon id={cat.id} className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-medium leading-snug">
                          {pick(cat.label)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#E5E2D8] pt-5">
                <h3 className="text-sm font-semibold text-[#121826]">
                  {t.profile.fields.occupationsLabel}
                </h3>
                <p className="mt-0.5 text-xs text-[#525C6E]">
                  {t.profile.fields.occupationsHint}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {metadata.occupations.map((occ) => {
                    const selected = occupations.includes(occ.id);
                    return (
                      <button
                        key={occ.id}
                        type="button"
                        onClick={() => toggleOccupation(occ.id)}
                        aria-pressed={selected}
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                          selected
                            ? "border-[#14534B] bg-[#14534B] text-white"
                            : "border-[#D8D4C8] bg-white text-[#121826] hover:border-[#14534B]"
                        }`}
                      >
                        {pick(occ.label)}
                      </button>
                    );
                  })}
                </div>

                {occupations.includes("other") && (
                  <div className="mt-4">
                    <label
                      htmlFor="custom-occ"
                      className="block text-sm font-medium text-[#121826]"
                    >
                      {t.profile.fields.customOccupation}
                    </label>
                    <input
                      id="custom-occ"
                      type="text"
                      value={customOccupation}
                      onChange={(e) => setCustomOccupation(e.target.value)}
                      placeholder="e.g., Weaver, Tailor"
                      className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: Location */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="state" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.state}
                  </label>
                  <select
                    id="state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  >
                    {metadata.states.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="district" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.district} *
                  </label>
                  <input
                    id="district"
                    type="text"
                    value={district}
                    onChange={(e) => {
                      clearServerSnapshot();
                      setDistrict(e.target.value);
                    }}
                    placeholder="e.g., Pune"
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sub-district" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.subDistrict}
                  </label>
                  <input
                    id="sub-district"
                    type="text"
                    value={subDistrict}
                    onChange={(e) => setSubDistrict(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label htmlFor="village-city" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.villageCity}
                  </label>
                  <input
                    id="village-city"
                    type="text"
                    value={villageCity}
                    onChange={(e) => setVillageCity(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.areaType}
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    {(["rural", "urban"] as AreaType[]).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setAreaType(a)}
                        className={`flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-medium transition-all ${
                          areaType === a
                            ? "border-[#14534B] bg-[#EFF5F3] text-[#14534B]"
                            : "border-[#D8D4C8] bg-white text-[#525C6E]"
                        }`}
                      >
                        {a === "rural" ? t.profile.fields.rural : t.profile.fields.urban}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="pincode" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.pincode}
                  </label>
                  <input
                    id="pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                    placeholder="411001"
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Income */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="income-inr" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.annualIncome}
                  </label>
                  <input
                    id="income-inr"
                    type="number"
                    min={0}
                    step={5000}
                    value={annualIncome}
                    onChange={(e) => setAnnualIncome(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label htmlFor="income-bracket" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.incomeBracket}
                  </label>
                  <select
                    id="income-bracket"
                    value={incomeBracket}
                    onChange={(e) => setIncomeBracket(e.target.value as IncomeBracket | "")}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  >
                    <option value="">—</option>
                    <option value="under_100k">Under ₹1,00,000</option>
                    <option value="100k_to_250k">₹1,00,000 – ₹2,50,000</option>
                    <option value="250k_to_500k">₹2,50,000 – ₹5,00,000</option>
                    <option value="500k_to_800k">₹5,00,000 – ₹8,00,000</option>
                    <option value="above_800k">Above ₹8,00,000</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ration-card" className="block text-sm font-medium text-[#121826]">
                  {t.profile.fields.rationCard}
                </label>
                <select
                  id="ration-card"
                  value={rationCard}
                  onChange={(e) => setRationCard(e.target.value as RationCardType)}
                  className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                >
                  <option value="unknown">Unknown / Not sure</option>
                  <option value="none">None</option>
                  <option value="apl">APL (Above Poverty Line)</option>
                  <option value="bpl">BPL (Below Poverty Line)</option>
                  <option value="aay">AAY (Antyodaya)</option>
                  <option value="phh">PHH (Priority Household)</option>
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E2D8] px-3.5 py-3 text-sm text-[#121826]">
                  <input
                    type="checkbox"
                    checked={hasBpl}
                    onChange={(e) => setHasBpl(e.target.checked)}
                    className="h-4 w-4 accent-[#14534B]"
                  />
                  {t.profile.fields.bplLabel}
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E2D8] px-3.5 py-3 text-sm text-[#121826]">
                  <input
                    type="checkbox"
                    checked={isTaxPayer}
                    onChange={(e) => setIsTaxPayer(e.target.checked)}
                    className="h-4 w-4 accent-[#14534B]"
                  />
                  {t.profile.fields.taxPayerLabel}
                </label>
              </div>
            </div>
          )}

          {/* STEP 4: Family Details */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="hh-size" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.householdSize}
                  </label>
                  <input
                    id="hh-size"
                    type="number"
                    min={1}
                    max={30}
                    value={householdSize}
                    onChange={(e) => setHouseholdSize(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label htmlFor="marital" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.maritalStatus}
                  </label>
                  <select
                    id="marital"
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] bg-white px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  >
                    <option value="prefer_not_to_say">Prefer not to say</option>
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="widowed">Widowed</option>
                    <option value="separated">Separated</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="dependents" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.dependentsCount}
                  </label>
                  <input
                    id="dependents"
                    type="number"
                    min={0}
                    max={29}
                    value={dependentsCount}
                    onChange={(e) => setDependentsCount(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label htmlFor="children" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.childrenCount}
                  </label>
                  <input
                    id="children"
                    type="number"
                    min={0}
                    max={20}
                    value={childrenCount}
                    onChange={(e) => setChildrenCount(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
                <div>
                  <label htmlFor="seniors" className="block text-sm font-medium text-[#121826]">
                    {t.profile.fields.seniorCount}
                  </label>
                  <input
                    id="seniors"
                    type="number"
                    min={0}
                    max={20}
                    value={seniorCount}
                    onChange={(e) => setSeniorCount(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E2D8] px-3.5 py-3 text-sm text-[#121826]">
                  <input
                    type="checkbox"
                    checked={hasPwdFamily}
                    onChange={(e) => setHasPwdFamily(e.target.checked)}
                    className="h-4 w-4 accent-[#14534B]"
                  />
                  {t.profile.fields.pwdFamilyLabel}
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E2D8] px-3.5 py-3 text-sm text-[#121826]">
                  <input
                    type="checkbox"
                    checked={isSingleParent}
                    onChange={(e) => setIsSingleParent(e.target.checked)}
                    className="h-4 w-4 accent-[#14534B]"
                  />
                  {t.profile.fields.singleParentLabel}
                </label>
              </div>
            </div>
          )}

          {/* STEP 5: Documents Checklist */}
          {step === 5 && (
            <div className="space-y-4">
              <p className="text-xs text-[#525C6E]">{t.profile.fields.documentsHint}</p>
              <div className="divide-y divide-[#EFECE3] rounded-xl border border-[#E5E2D8]">
                {metadata.document_types.map((doc) => {
                  const current = docStatuses[doc.id];
                  return (
                    <div
                      key={doc.id}
                      className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-sm font-medium text-[#121826]">
                        {pick(doc.label)}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(["available", "missing", "expired", "mismatch"] as DocumentStatus[]).map(
                          (st) => {
                            const active = current === st;
                            const activeStyle =
                              st === "available"
                                ? "bg-[#14534B] text-white border-[#14534B]"
                                : st === "missing"
                                  ? "bg-[#525C6E] text-white border-[#525C6E]"
                                  : st === "expired"
                                    ? "bg-[#C96A1E] text-white border-[#C96A1E]"
                                    : "bg-[#B42318] text-white border-[#B42318]";
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setDocStatus(doc.id, st)}
                                aria-pressed={active}
                                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  active
                                    ? activeStyle
                                    : "border-[#D8D4C8] bg-white text-[#525C6E] hover:bg-[#F9F8F4]"
                                }`}
                              >
                                {t.profile.docStatuses[st]}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error / Status banners */}
          {errorMsg && (
            <div className="mt-5 rounded-xl border border-[#F3C1BC] bg-[#FEF3F2] px-4 py-3 text-sm text-[#B42318]">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#BBD6CF] bg-[#EFF5F3] px-4 py-3 text-sm text-[#14534B]">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Navigation buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE3] pt-5">
            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="cursor-pointer rounded-full border border-[#D8D4C8] bg-white px-4 py-2 text-sm font-medium text-[#121826] transition-colors hover:bg-[#F9F8F4]"
                >
                  {t.profile.backBtn}
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="cursor-pointer rounded-full px-3 py-2 text-xs font-medium text-[#525C6E] hover:text-[#121826]"
              >
                {t.profile.resetBtn}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleValidateApi}
                disabled={submitting}
                className="cursor-pointer rounded-full border border-[#14534B]/40 bg-white px-4 py-2 text-sm font-medium text-[#14534B] transition-colors hover:bg-[#EFF5F3] disabled:opacity-60"
              >
                {t.profile.validateBtn}
              </button>

              {step < t.profile.stepLabels.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(5, s + 1))}
                  className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E3D37]"
                >
                  {t.profile.nextBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={submitting}
                  className="cursor-pointer rounded-full bg-[#14534B] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E3D37] disabled:opacity-60"
                >
                  {submitting ? t.profile.savingBtn : t.profile.saveBtn}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      <ProfileSummaryCard
        readiness={readiness}
        categoriesCount={citizenCategories.length}
        occupationsCount={occupations.length}
        savedProfileId={savedProfileId}
        offlineFallback={offlineFallback}
      />
    </div>
  );
}
