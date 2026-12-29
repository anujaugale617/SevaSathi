"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { UniversalCitizenProfileRecord } from "@/types/profile";
import { FALLBACK_METADATA } from "@/lib/constants";
import { deleteProfile, listProfiles } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { CitizenTypeGrid } from "@/components/CitizenTypeGrid";
import { ArrowRightIcon, DeskIcon, ShieldIcon } from "@/components/Icons";

export default function CscPage() {
  const { locale, t } = useLanguage();
  const [cscCode, setCscCode] = useState("MH-CSC-DEMO-01");
  const [profiles, setProfiles] = useState<UniversalCitizenProfileRecord[]>([]);
  const [offline, setOffline] = useState(false);

  const loadProfiles = useCallback(async () => {
    try {
      const data = await listProfiles(locale);
      setProfiles(data);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [locale]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const handleDelete = async (id: string) => {
    try {
      await deleteProfile(id, locale);
      setProfiles((prev) => prev.filter((p) => p.profile_id !== id));
    } catch {
      // ignore offline error
    }
  };

  const launchParams = new URLSearchParams({ mode: "csc_operator" });
  if (cscCode.trim()) launchParams.set("csc", cscCode.trim());

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-2xl animate-fade-up">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#14534B]">
          <DeskIcon className="h-4 w-4" />
          {t.cscHub.eyebrow}
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#121826] sm:text-4xl">
          {t.cscHub.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[#525C6E]">
          {t.cscHub.lead}
        </p>
      </div>

      {/* Desk entry + safeguard */}
      <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-6 shadow-xs">
          <h2 className="text-base font-semibold text-[#121826]">
            {t.cscHub.deskCardTitle}
          </h2>
          <div className="mt-4">
            <label
              htmlFor="operator-code"
              className="block text-sm font-medium text-[#121826]"
            >
              {t.cscHub.centerCodeLabel}
            </label>
            <input
              id="operator-code"
              type="text"
              value={cscCode}
              onChange={(e) => setCscCode(e.target.value)}
              placeholder={t.cscHub.centerCodePlaceholder}
              className="mt-1.5 w-full rounded-xl border border-[#D8D4C8] px-3.5 py-2.5 text-sm focus:border-[#14534B] focus:outline-none focus:ring-2 focus:ring-[#14534B]/20"
            />
          </div>
          <Link
            href={`/profile?${launchParams.toString()}`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0E3D37]"
          >
            {t.cscHub.startAssistedBtn}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="rounded-2xl border border-[#F2D9BF] bg-[#FDF6EE] p-6">
          <div className="flex items-center gap-2 text-[#9A4E10]">
            <ShieldIcon className="h-5 w-5" />
            <h2 className="text-base font-semibold">{t.cscHub.reminderTitle}</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#7A3F0E]">
            {t.cscHub.reminderBody}
          </p>
        </div>
      </div>

      {/* Category quick jump */}
      <section className="mt-12">
        <h2 className="text-xl font-bold tracking-tight text-[#121826]">
          {t.cscHub.quickStartTitle}
        </h2>
        <div className="mt-5">
          <CitizenTypeGrid
            categories={FALLBACK_METADATA.citizen_categories}
            mode="csc_operator"
            cscCode={cscCode}
          />
        </div>
      </section>

      {/* Active Phase 1 in-memory session profiles */}
      <section className="mt-12 rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#121826]">
              {t.cscHub.sessionsTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#525C6E]">
              {t.cscHub.sessionsSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={loadProfiles}
            className="cursor-pointer rounded-full border border-[#D8D4C8] px-3.5 py-1.5 text-xs font-medium text-[#121826] hover:bg-[#F9F8F4]"
          >
            {t.cscHub.refreshBtn}
          </button>
        </div>

        {offline ? (
          <p className="mt-5 rounded-xl bg-[#F9F8F4] px-4 py-3 text-sm text-[#525C6E]">
            {t.cscHub.offlineNote}
          </p>
        ) : profiles.length === 0 ? (
          <p className="mt-5 rounded-xl bg-[#F9F8F4] px-4 py-3 text-sm text-[#525C6E]">
            {t.cscHub.noSessions}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2D8] text-xs text-[#525C6E]">
                  <th className="py-2.5 pr-4 font-medium">ID</th>
                  <th className="py-2.5 pr-4 font-medium">Alias</th>
                  <th className="py-2.5 pr-4 font-medium">Mode</th>
                  <th className="py-2.5 pr-4 font-medium">Groups</th>
                  <th className="py-2.5 pr-4 font-medium">Readiness</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE3]">
                {profiles.map((rec) => (
                  <tr key={rec.profile_id}>
                    <td className="py-3 pr-4 font-mono text-xs text-[#14534B]">
                      {rec.profile_id}
                    </td>
                    <td className="py-3 pr-4 text-[#121826]">
                      {rec.profile.display_name || "—"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#525C6E]">
                      {rec.profile.entry_mode === "csc_operator"
                        ? `CSC${rec.profile.csc_center_code ? ` (${rec.profile.csc_center_code})` : ""}`
                        : "Citizen"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#525C6E]">
                      {rec.profile.citizen_categories.length}
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold text-[#14534B]">
                      {rec.readiness.completion_percent}%
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(rec.profile_id)}
                        className="cursor-pointer rounded-full border border-[#F3C1BC] px-2.5 py-1 text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2]"
                      >
                        {t.cscHub.deleteBtn}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
