"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { deleteProfile, fetchProfile, exportProfile, updateProfile } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { fromProfile, type ProfileForm } from "@/lib/profileForm";
import { forgetProfile, type SavedProfile } from "@/lib/profiles";
import { useLoad } from "@/lib/useLoad";
import { ProfileSummary } from "./ProfileSummary";
import { onboardingText, onboardingSteps } from "@/lib/onboardingCopy";
import { readSession, clearSession } from "@/lib/starkSession";
import { CheckCircleIcon, PersonIcon } from "./Icons";
import { LoadError } from "./LoadError";
import { Loading, Notice, Tabs, card, plainBtn, primaryBtn, secondaryBtn } from "./ui";

export function SavedProfileView({ current, saved, justSaved, onSelect, onEdit, onNew }: {
  current: SavedProfile;
  saved: SavedProfile[];
  justSaved: boolean;
  onSelect: (id: string) => void;
  onEdit: (form: ProfileForm, step?: number) => void;
  onNew: () => void;
}) {
  const { locale, u } = useLanguage();
  const c = (key: Parameters<typeof onboardingText>[1]) => onboardingText(locale, key);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { data, error: loadError, reload } = useLoad(useCallback(() => fetchProfile(current.id, locale), [current.id, locale]));

  useEffect(() => {
    if (justSaved) heading.current?.focus();
  }, [justSaved]);

  const remove = async () => {
    setError(null);
    setBusy(true);
    try {
      await deleteProfile(current.id, locale);
      forgetProfile(current.id);
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };

  const p = data?.profile;
  const download = async () => {
    setBusy(true); setError(null);
    try {
      const record = await exportProfile(current.id, locale);
      const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], {type: "application/json"}));
      const a = document.createElement("a"); a.href = url; a.download = "sevasathi-profile.json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const consent = async (enabled: boolean) => {
    if (!p) return;
    setBusy(true); setError(null);
    try {
      await updateProfile(current.id, { ...p, details: { sensitive_consent: false, ...p.details, stark_consent: enabled } }, locale);
      if (!enabled && readSession().profileId === current.id) clearSession();
      reload();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-6">
      {saved.length > 1 && (
        <Tabs
          label={u("whichProfile")}
          active={current.id}
          onChange={onSelect}
          tabs={saved.map((s) => ({ id: s.id, label: s.name || u("unnamed") }))}
        />
      )}
      {justSaved && (
        <Notice>
          <h2 ref={heading} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold outline-none">
            <CheckCircleIcon className="h-6 w-6" />
            {u("savedTitle")}
          </h2>
        </Notice>
      )}
      {loadError && <LoadError message={loadError} onRetry={reload} />}
      {!data && !loadError && <Loading />}
      {p && (
        <section className={card}>
          <h2 className="flex items-center gap-3 text-2xl font-bold text-ink">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">{p.display_name?.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join("").toUpperCase() || <PersonIcon className="h-6 w-6" />}</span>
            {p.display_name || u("unnamed")}
          </h2>
          <p className="mt-3 text-ink-muted">{c("notice")}</p>
          {data?.storage_mode === "in_memory" && <Notice tone="warn">{c("temporary")}</Notice>}
          <p className="mt-4 font-semibold">{c("completion")}: {data?.readiness.completion_percent}%</p>
          <progress className="w-full accent-brand" max={100} value={data?.readiness.completion_percent} aria-label={c("completion")} />
          <div className="my-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[Boolean(p.display_name && p.age != null), Boolean(p.location.village_or_city), Boolean(p.education), true, true, null].map((complete, i) => <button key={i} type="button" className="rounded-lg border border-line p-3 text-left hover:bg-brand-soft" onClick={() => onEdit(fromProfile(p), i)}><span className="block font-semibold">{c(onboardingSteps[i])}</span><span className="text-sm text-ink-muted">{complete === null ? u("st_optional") : complete ? c("completed") : u("st_pending")}</span></button>)}
          </div>
          {(!p.education || !p.location.village_or_city || !p.display_name) && <div className="mt-3"><p>{c("missing")}</p><button type="button" className={secondaryBtn} onClick={() => onEdit(fromProfile(p))}>{[!p.display_name && c("personal"), !p.location.village_or_city && c("address"), !p.education && c("education")].filter(Boolean).join(" · ")}</button></div>}
          <label className="mt-5 flex items-start gap-3"><input type="checkbox" className="mt-1" checked={p.details?.stark_consent ?? false} disabled={busy} onChange={e => consent(e.target.checked)} />{c("ai")}</label>
          <div className="mt-6"><ProfileSummary profile={p} /></div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/schemes?tab=finder&profile_id=${encodeURIComponent(current.id)}`} className={primaryBtn}>{u("findMySchemes")}</Link>
            <button type="button" onClick={() => onEdit(fromProfile(p))} className={secondaryBtn}>{u("edit")}</button>
            <button type="button" disabled={busy} onClick={download} className={secondaryBtn}>{c("export")}</button>
            <button type="button" onClick={onNew} className={secondaryBtn}>{u("newProfile")}</button>
          </div>
        </section>
      )}
      <p className="text-ink-muted">{u(current.shared ? "keepNoteShared" : "keepNote")}</p>
      {confirming ? (
        <Notice tone="bad">
          <p>{u("deleteAsk")}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={remove} disabled={busy} className={secondaryBtn}>{u("deleteProfile")}</button>
            <button type="button" onClick={() => setConfirming(false)} className={plainBtn}>{u("cancel")}</button>
          </div>
        </Notice>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={plainBtn}>{u("deleteProfile")}</button>
      )}
      {error && <div role="alert"><Notice tone="bad">{error}</Notice></div>}
    </div>
  );
}
