"use client";

import React, { useEffect, useRef, useState } from "react";
import { ProfileSummary } from "./ProfileSummary";
import { onboardingText, onboardingSteps } from "@/lib/onboardingCopy";
import type { EducationLevel } from "@/types/profile";
import type { DocumentStatus } from "@/types/profile";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { ApiError, createProfile, updateProfile } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import type { UiKey } from "@/lib/i18n/ui";
import {
  STEP_FIELDS,
  ageFromDob,
  serverErrors,
  toPayload,
  validate,
  type FormErrors,
  type ProfileForm,
} from "@/lib/profileForm";
import { profileToken, rememberProfile } from "@/lib/profiles";
import { CategoryIcon, ShieldIcon } from "./Icons";
import { Notice, card, inputCls, plainBtn, primaryBtn, secondaryBtn } from "./ui";

const LAST = STEP_FIELDS.length - 1;
const STATUSES: DocumentStatus[] = ["available", "missing", "expired", "mismatch"];
const RATION = ["unknown", "none", "apl", "bpl", "aay", "phh"] as const;
const MARITAL = ["prefer_not_to_say", "single", "married", "widowed", "separated"] as const;

type TextKey = {
  [K in keyof ProfileForm]: ProfileForm[K] extends string ? K : never;
}[keyof ProfileForm];

export function ProfileFormSteps({ initial, initialStep = 0, profileId, onSaved, onCancel }: {
  initial: ProfileForm;
  initialStep?: number;
  profileId?: string;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}) {
  const { locale, setLocale, pick, t, u } = useLanguage();
  const c = (key: Parameters<typeof onboardingText>[1]) => onboardingText(locale, key);
  const f = t.profile.fields;
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState(initialStep);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const root = useRef<HTMLFormElement>(null);
  const moved = useRef(false);
  const draftKey = "seva-draft-" + (profileId ?? (initial.assisted ? "assisted" : "new"));
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftStatus, setDraftStatus] = useState<"saved" | "draftError" | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.version === 1 && draft.form && Array.isArray(draft.form.occupations)) {
          setForm({ ...initial, ...draft.form, consent: false });
          setStep(Math.max(0, Math.min(LAST, Number(draft.step) || 0)));
          setDraftEnabled(true);
        }
      }
    } catch { setDraftStatus("draftError"); }
    setHydrated(true);
  }, [draftKey]);
  const saveDraft = () => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ version: 1, form: { ...form, consent: false }, step }));
      setDraftStatus("saved");
    } catch { setDraftStatus("draftError"); }
  };
  useEffect(() => {
    if (!hydrated || !draftEnabled) return;
    const timer = setTimeout(saveDraft, 600);
    return () => clearTimeout(timer);
  }, [form, step, draftEnabled, hydrated]);
  const clearDraft = () => { try { sessionStorage.removeItem(draftKey); } catch {} setDraftEnabled(false); setDraftStatus(null); };


  // After moving, focus the first problem, or the step heading, so nobody is lost.
  useEffect(() => {
    if (!moved.current) return;
    const target = root.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid=true] input");
    (target ?? root.current?.querySelector<HTMLElement>("h2"))?.focus();
  }, [step, errors]);

  const set = (patch: Partial<ProfileForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) delete next[key as keyof ProfileForm];
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  };

  /** Shows the given problems and opens the first step that has one. */
  const show = (found: FormErrors, steps: number[]): boolean => {
    const bad = steps.find((i) => STEP_FIELDS[i].some((key) => found[key]));
    if (bad === undefined) return false;
    moved.current = true;
    setErrors(found);
    setStep(bad);
    return true;
  };
  const go = (next: number) => {
    moved.current = true;
    setErrors({});
    setFailure(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    if (step < LAST) {
      if (!show(found, [step])) go(step + 1);
      return;
    }
    if (show(found, STEP_FIELDS.map((_, i) => i))) return;
    setSaving(true);
    setFailure(null);
    try {
      const payload = toPayload(form, locale);
      const name = form.name.trim();
      if (profileId) {
        await updateProfile(profileId, payload, locale);
        rememberProfile({ id: profileId, token: profileToken(profileId)!, name, shared: form.assisted });
        clearDraft();
        onSaved(profileId);
      } else {
        const created = await createProfile(payload, locale);
        rememberProfile({ id: created.profile_id, token: created.owner_token, name, shared: form.assisted });
        clearDraft();
        onSaved(created.profile_id);
      }
    } catch (err) {
      setFailure((err as Error).message);
      if (err instanceof ApiError) show(serverErrors(err.fields), STEP_FIELDS.map((_, i) => i));
      setSaving(false);
    }
  };

  const problem = (key: keyof ProfileForm) =>
    errors[key] && <span id={`${key}-error`} className="mt-1 block font-medium text-danger">{u(errors[key] as UiKey)}</span>;
  const invalid = (key: keyof ProfileForm) =>
    errors[key] ? { "aria-invalid": true, "aria-describedby": `${key}-error` } : {};

  const text = (key: TextKey, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <label className="block font-semibold text-ink">
      {label}
      <input
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        {...invalid(key)}
        {...props}
        className={`${inputCls} font-normal`}
      />
      {hint && <span className="mt-1 block font-normal text-ink-muted">{hint}</span>}
      {problem(key)}
    </label>
  );
  const choose = (key: TextKey, label: string, options: Array<[string, string]>) => (
    <label className="block font-semibold text-ink">
      {label}
      <select value={form[key]} onChange={(e) => set(key === "state" ? { state: e.target.value, district: "", subDistrict: "", village: "", pincode: "" } : { [key]: e.target.value })} {...invalid(key)} className={`${inputCls} font-normal`}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      {problem(key)}
    </label>
  );
  const tick = (key: "bpl" | "taxPayer" | "disability" | "singleParent" | "consent" | "starkConsent" | "sensitiveConsent", label: string) => (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-ink">
      <input type="checkbox" checked={form[key]} onChange={(e) => set(key === "sensitiveConsent" && !e.target.checked ? { sensitiveConsent: false, categories: [], disability: false } : { [key]: e.target.checked })} {...invalid(key)} className="h-5 w-5 shrink-0 accent-brand" />
      {label}
    </label>
  );
  const many = (key: "categories" | "occupations", label: string, hint: string, options: Array<{ id: string; label: Parameters<typeof pick>[0] }>, icons = false) => (
    <fieldset data-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined}>
      <legend className="text-lg font-semibold text-ink">{label}</legend>
      <p className="text-ink-muted">{hint}</p>
      {problem(key)}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.id}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2 text-ink has-checked:border-brand has-checked:bg-brand-soft"
          >
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-brand"
              checked={form[key].includes(o.id)}
              onChange={(e) => set({ [key]: e.target.checked ? [...form[key], o.id] : form[key].filter((id) => id !== o.id) })}
            />
            {icons && <CategoryIcon id={o.id} className="h-5 w-5 shrink-0 text-brand" />}
            {pick(o.label)}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const pair = "grid gap-5 sm:grid-cols-2";
  const derivedAge = ageFromDob(form.dob);

  return (
    <form ref={root} onSubmit={submit} noValidate className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-start gap-3 text-ink">
        <ShieldIcon className="mt-1 h-5 w-5 shrink-0 text-brand" />
        <p>{t.profile.privacyBanner}</p>
      </div>

      <p className="text-sm text-ink-muted">{c("notice")}</p>
      <label className="flex items-center gap-3"><input type="checkbox" checked={draftEnabled} onChange={e => { if (e.target.checked) setDraftEnabled(true); else clearDraft(); }} />{c("draft")}</label>
      <p role="status">{draftStatus && c(draftStatus)}</p>
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <nav aria-label={c("completion")} className="flex gap-2 overflow-x-auto lg:flex-col">
        {onboardingSteps.map((key, i) => <button key={key} type="button" aria-current={step === i ? "step" : undefined} onClick={() => go(i)} className={step === i ? primaryBtn : secondaryBtn}>{i + 1}. {c(key)}</button>)}
      </nav>
      <div className={card}>
        <div>
          <p className="font-medium text-ink-muted">
            {u("stepOf").replace("{n}", String(step + 1)).replace("{total}", String(LAST + 1))}
          </p>
          <h2 tabIndex={-1} className="text-2xl font-bold text-ink outline-none">{c(onboardingSteps[step])}</h2>
          <p>{Math.round(step / LAST * 100)}%</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={c("completion")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(step / LAST * 100)}>
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(step / LAST) * 100}%` }} />
          </div>
        </div>

        {step === 0 && (
          <>
            {form.assisted && text("centre", f.cscCode, { maxLength: 24 })}
            {text("name", c("fullName"), { maxLength: 100, autoComplete: "name" })}
            <div className={pair}>
              {text("mobile", c("mobile"), { inputMode: "tel", maxLength: 10, autoComplete: "tel-national" })}
              {text("email", c("email"), { type: "email", maxLength: 254, autoComplete: "email" })}
              {choose("gender", c("gender"), [["", u("select")], ["female", c("female")], ["male", c("male")], ["other", c("other")]])}
              <label>{c("language")}<select className={inputCls} value={locale} onChange={e => setLocale(e.target.value as typeof locale)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select></label>
            </div>
            <div className={pair}>
              {text("dob", f.dob, { type: "date", max: new Date().toISOString().slice(0, 10) })}
              {form.dob
                ? <p className="self-end pb-3 text-lg text-ink">{f.age}: <strong>{derivedAge ?? ""}</strong></p>
                : text("age", f.age, { inputMode: "numeric", maxLength: 3 }, f.ageDerivedHint)}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            {many("occupations", f.occupationsLabel, f.occupationsHint, META.occupations)}
            {form.occupations.includes("other") && text("otherWork", f.customOccupation, { maxLength: 80 })}
            {choose("employment", c("employment"), [["", u("select")], ...(["student", "employed", "self_employed", "unemployed", "retired", "other"] as const).map(id => [id, c(id)] as [string, string])])}
            <label className="block">{c("qualification")}<select className={inputCls} value={form.education?.level ?? ""} onChange={e => set({ education: e.target.value ? { level: e.target.value as EducationLevel } : null })}><option value="">{u("select")}</option>{(["below_10", "class_10", "class_12", "diploma_iti", "graduate", "postgraduate"] as const).map(id => <option key={id} value={id}>{c(id)}</option>)}</select></label>
            {form.occupations.includes("student") && form.education && <label className="block">{c("course")}<input className={inputCls} maxLength={80} value={form.education.course ?? ""} onChange={e => set({education: { ...form.education!, course: e.target.value || null }})}/></label>}
          </>
        )}
        {step === 1 && (
          <div className={pair}>
            {choose("state", f.state, [["", u("select")], ...META.states.map((s): [string, string] => [s, s])])}
            {text("district", f.district, { maxLength: 80 })}
            {choose("area", f.areaType, [["", u("select")], ["rural", f.rural], ["urban", f.urban]])}
            {text("pincode", f.pincode, { inputMode: "numeric", maxLength: 6, autoComplete: "postal-code" })}
            {text("subDistrict", f.subDistrict, { maxLength: 80 })}
            {text("village", f.villageCity, { maxLength: 100 })}
            {text("address", c("residential"), { maxLength: 300, autoComplete: "street-address" })}
          </div>
        )}
        {step === 4 && (
          <>
            <div className={pair}>
              {text("incomeSource", c("source"), { maxLength: 100 })}
              {text("income", f.annualIncome, { inputMode: "numeric", maxLength: 8 })}
              {choose("bracket", f.incomeBracket, [
                ["", u("select")],
                ["under_100k", `${u("under")} ₹1,00,000`],
                ["100k_to_250k", "₹1,00,000 – ₹2,50,000"],
                ["250k_to_500k", "₹2,50,000 – ₹5,00,000"],
                ["500k_to_800k", "₹5,00,000 – ₹8,00,000"],
                ["above_800k", `${u("above")} ₹8,00,000`],
              ])}
              {choose("ration", f.rationCard, RATION.map((id) => [id, u(`rc_${id}`)]))}
            </div>
            <div className="space-y-3">
              {tick("bpl", f.bplLabel)}
              {tick("taxPayer", f.taxPayerLabel)}
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <div className={pair}>
              {choose("householdStructure", c("structure"), [["", u("select")], ...(["single", "nuclear", "joint", "other"] as const).map(id => [id, c(id)] as [string, string])])}
              {text("household", f.householdSize, { inputMode: "numeric", maxLength: 2 })}
              {choose("marital", f.maritalStatus, MARITAL.map((id) => [id, u(`ms_${id}`)]))}
              {text("dependents", f.dependentsCount, { inputMode: "numeric", maxLength: 2 })}
              {text("children", f.childrenCount, { inputMode: "numeric", maxLength: 2 })}
              {text("seniors", f.seniorCount, { inputMode: "numeric", maxLength: 2 })}
            </div>
            <div className="space-y-3">
              {tick("singleParent", f.singleParentLabel)}
            </div>
          </>
        )}
        {step === 5 && (
          <>
            {tick("sensitiveConsent", c("sensitive"))}
            {form.sensitiveConsent && <>{many("categories", f.categoriesLabel, f.categoriesHint, META.citizen_categories, true)}{tick("disability", f.pwdFamilyLabel)}</>}
            <p className="text-ink-muted">{f.documentsHint}</p>
            <div className="grid gap-5 sm:grid-cols-2">
              {META.document_types.filter(d => {
                if (["caste_certificate", "disability_certificate"].includes(d.id)) return form.sensitiveConsent;
                if (d.id === "land_record") return form.occupations.includes("farmer");
                if (d.id === "education_certificate") return form.occupations.includes("student");
                if (d.id === "worker_registration") return form.occupations.some(id => ["daily_wage_worker", "construction_worker", "agricultural_worker", "gig_delivery_worker", "domestic_worker"].includes(id));
                return true;
              }).map((d) => (
                <label key={d.id} className="flex flex-col justify-end font-semibold text-ink">
                  {pick(d.label)}
                  <select
                    value={form.documents[d.id] ?? ""}
                    onChange={(e) => {
                      const documents = { ...form.documents };
                      if (e.target.value) documents[d.id] = e.target.value as DocumentStatus;
                      else delete documents[d.id];
                      set({ documents });
                    }}
                    className={`${inputCls} font-normal`}
                  >
                    <option value="">{u("select")}</option>
                    {STATUSES.map((s) => <option key={s} value={s}>{u(s)}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
        {step === LAST && (
          <>
            <ProfileSummary profile={toPayload(form, locale)} />
            {tick("starkConsent", c("ai"))}
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-ink">{u("consentTitle")}</h3>
              {tick("consent", u(form.assisted ? "consentCsc" : "consentLabel"))}
              {problem("consent")}
              <p className="text-ink-muted">{u(form.assisted ? "keepNoteShared" : "keepNote")}</p>
            </div>
          </>
        )}

        <div role="alert">
          {(failure || Object.keys(errors).length > 0) && <Notice tone="bad">{failure ?? u("fixFields")}</Notice>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <div className="flex gap-2">
            {step > 0 && <button type="button" onClick={() => go(step - 1)} className={secondaryBtn}>{t.profile.backBtn}</button>}
            {onCancel && <button type="button" onClick={onCancel} className={plainBtn}>{u("cancel")}</button>}
          </div>
          <button type="submit" disabled={saving} className={primaryBtn}>
            {step < LAST ? t.profile.nextBtn : saving ? t.profile.savingBtn : profileId ? u("saveChanges") : t.profile.saveBtn}
          </button>
        </div>
      </div>
      </div>
      <div className="flex flex-wrap gap-3"><button type="button" className={secondaryBtn} onClick={() => { setDraftEnabled(true); saveDraft(); }}>{c("later")}</button><button type="button" className={plainBtn} onClick={clearDraft}>{c("discard")}</button></div>
    </form>
  );
}
