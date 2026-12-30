"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { InterviewReply } from "@/types/interview";
import type { AreaType } from "@/types/profile";
import { createProfile, fetchProfile, updateProfile } from "@/lib/api";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { useLanguage } from "@/lib/LanguageContext";
import type { UiKey } from "@/lib/i18n/ui";
import { formFromFacts, fromProfile, toPayload, validate, type FormErrors, type ProfileForm } from "@/lib/profileForm";
import { profileToken, rememberProfile } from "@/lib/profiles";
import { readSession, writeSession } from "@/lib/starkSession";
import { Notice, card, inputCls, primaryBtn } from "./ui";

type Extra = Pick<ProfileForm, "name" | "age" | "state" | "district" | "area" | "income" | "household" | "occupations" | "otherWork">;
const NAMED: Array<keyof Extra> = ["age", "occupations", "otherWork", "state", "district", "area", "income", "household"];

/** Saves the conversation as a profile, only after the citizen agrees. Asks only for what is missing. */
export function SaveAnswers({ interview, profileId }: { interview: InterviewReply; profileId: string | null }) {
  const { locale, pick, t, u } = useLanguage();
  const f = t.profile.fields;
  const [extra, setExtra] = useState<Partial<Extra>>({});
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const fromTalk = formFromFacts(interview.facts, interview.groups);
  const needed = profileId ? [] : Object.keys(validate(fromTalk)).filter((k) => k in fromTalk) as Array<keyof ProfileForm>;
  const set = (patch: Partial<Extra>) => setExtra((e) => ({ ...e, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const base = profileId ? fromProfile((await fetchProfile(profileId, locale)).profile) : undefined;
      const form = { ...formFromFacts(interview.facts, interview.groups, base), ...extra, consent };
      const found = validate(form);
      setErrors(found);
      if (Object.keys(found).length) {
        // A problem in an answer this panel does not show can be fixed on the profile page.
        if (!Object.keys(found).some((k) => k === "consent" || needed.includes(k as keyof ProfileForm))) setFailure(u("fixFields"));
        return;
      }
      const payload = toPayload(form, locale);
      const name = form.name.trim();
      if (profileId) {
        await updateProfile(profileId, payload, locale);
        rememberProfile({ id: profileId, token: profileToken(profileId)!, name, shared: form.assisted });
      } else {
        const created = await createProfile(payload, locale);
        rememberProfile({ id: created.profile_id, token: created.owner_token, name, shared: false });
        writeSession({ ...readSession(), profileId: created.profile_id });
      }
      setDone(true);
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const problem = (key: keyof ProfileForm) =>
    errors[key] && <span className="mt-1 block font-medium text-danger">{u(errors[key] as UiKey)}</span>;
  const text = (key: "name" | "age" | "district" | "income" | "household" | "otherWork", label: string, numeric = false) => (
    <label key={key} className="block font-semibold text-ink">
      {label}
      <input
        value={extra[key] ?? ""}
        inputMode={numeric ? "numeric" : undefined}
        maxLength={80}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => set({ [key]: e.target.value })}
        className={`${inputCls} font-normal`}
      />
      {problem(key)}
    </label>
  );
  const select = (key: keyof Extra, label: string, value: string, options: Array<[string, string]>, onPick: (v: string) => void) => (
    <label key={key} className="block font-semibold text-ink">
      {label}
      <select value={value} aria-invalid={Boolean(errors[key])} onChange={(e) => onPick(e.target.value)} className={`${inputCls} font-normal`}>
        <option value="">{u("select")}</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      {problem(key)}
    </label>
  );
  const field = (key: keyof Extra) => {
    if (key === "occupations")
      return select(key, u("occupation"), extra.occupations?.[0] ?? "", META.occupations.filter((o) => o.id !== "other").map((o) => [o.id, pick(o.label)]), (v) => set({ occupations: v ? [v] : [] }));
    if (key === "state") return select(key, u("state"), extra.state ?? "", META.states.map((s) => [s, s]), (v) => set({ state: v }));
    if (key === "area")
      return select(key, f.areaType, extra.area ?? "", [["rural", f.rural], ["urban", f.urban]], (v) => set({ area: v as AreaType }));
    if (key === "otherWork") return text(key, u("occupation"));
    return text(key as "age", { age: f.age, district: f.district, income: f.annualIncome, household: f.householdSize }[key as "age"], key !== ("district" as string));
  };

  if (done) {
    return (
      <div role="status">
        <Notice>
          <p className="text-lg font-bold">{u("savedTitle")}</p>
          <p>{u("keepNote")}</p>
          <Link href="/profile" className={`${primaryBtn} mt-3`}>{u("profileTitle")}</Link>
        </Notice>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className={`${card} space-y-4`}>
      <div>
        <h2 className="text-xl font-bold text-ink">{u("keepAnswers")}</h2>
        {needed.length > 0 && <p className="text-ink-muted">{u("keepAnswersBody")}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {!profileId && text("name", f.displayName)}
        {NAMED.filter((k) => needed.includes(k)).map(field)}
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-ink">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5 shrink-0 accent-brand"
          checked={consent}
          aria-invalid={Boolean(errors.consent)}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>{u("consentLabel")}{problem("consent")}</span>
      </label>
      <button type="submit" disabled={busy} className={primaryBtn}>{u("keepAnswers")}</button>
      {failure && <div role="alert"><Notice tone="bad">{failure}</Notice></div>}
    </form>
  );
}
