"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { UniversalCitizenProfileInput } from "@/types/profile";
import type { SchemeDetail } from "@/types/scheme";
import { useLanguage } from "@/lib/LanguageContext";
import { useSavedProfiles } from "@/lib/profiles";
import { STARK, useStarkSession } from "@/lib/starkSession";
import { ChatIcon, PersonIcon } from "./Icons";
import { Notice, inputCls, primaryBtn, secondaryBtn } from "./ui";

const EXAMPLE = "example";
const EXAMPLE_PROFILE: UniversalCitizenProfileInput = {
  display_name: "Example",
  preferred_language: "en",
  entry_mode: "citizen",
  age: 31,
  citizen_categories: ["farmers_agricultural_workers", "women"],
  occupations: ["farmer"],
  location: { state: "Maharashtra", district: "Pune", area_type: "rural" },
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
    { document_id: "bank_passbook", status: "available" },
    { document_id: "land_record", status: "missing" },
  ],
  consent_acknowledged: true,
};

/** Who a page works with: a profile saved in this browser, the answers given to STARK, or a labelled example. */
export function useProfileChoice() {
  const saved = useSavedProfiles();
  const requested = useSearchParams().get("profile_id");
  const [picked, setPicked] = useState<string | null>(null);
  const { interview } = useStarkSession();
  const facts = interview?.can_recommend ? interview.facts : null;
  const wanted = picked ?? requested;
  const allowed = wanted === EXAMPLE || (wanted === STARK && facts) || saved.some((p) => p.id === wanted);
  const choice = allowed ? (wanted as string) : saved[0]?.id ?? (facts ? STARK : EXAMPLE);
  const isExample = choice === EXAMPLE;
  const subject = useMemo(
    () => (isExample ? { profile: EXAMPLE_PROFILE } : choice === STARK && facts ? { facts } : { profile_id: choice }),
    [choice, isExample, facts]
  );
  const profileId = isExample || choice === STARK ? null : choice;
  return { choice, setChoice: setPicked, isExample, profileId, subject };
}

export function ProfilePicker({ choice, onChange }: { choice: string; onChange: (id: string) => void }) {
  const { u } = useLanguage();
  const saved = useSavedProfiles();
  const { interview } = useStarkSession();
  return (
    <label className="block font-semibold text-ink">
      {u("whichProfile")}
      <select value={choice} onChange={(e) => onChange(e.target.value)} className={`${inputCls} font-normal`}>
        {saved.map((p) => (
          <option key={p.id} value={p.id}>{p.name || u("unnamed")}</option>
        ))}
        {interview?.can_recommend && <option value={STARK}>{u("starkAnswers")}</option>}
        <option value={EXAMPLE}>{u("exampleProfile")}</option>
      </select>
    </label>
  );
}

export function SchemePicker({ schemes, value, onChange }: {
  schemes: SchemeDetail[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { u, pick } = useLanguage();
  return (
    <label className="block font-semibold text-ink">
      {u("whichScheme")}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} font-normal`}>
        {schemes.map((s) => (
          <option key={s.id} value={s.id}>{pick(s.name)}</option>
        ))}
      </select>
    </label>
  );
}

export function ExampleNotice() {
  const { u } = useLanguage();
  // Printed documents carry their own specimen note.
  return (
    <div className="no-print"><Notice tone="warn">
      <p>{u("exampleNotice")}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link href="/stark" className={primaryBtn}><ChatIcon />{u("talkTab")}</Link>
        <Link href="/profile" className={secondaryBtn}><PersonIcon />{u("buildProfile")}</Link>
      </div>
    </Notice></div>
  );
}
