"use client";

import React from "react";
import Link from "next/link";
import type { ProfileReadinessSummary } from "@/types/profile";
import { useLanguage } from "@/lib/LanguageContext";
import { ArrowRightIcon, CheckCircleIcon, ShieldIcon } from "./Icons";

interface ProfileSummaryCardProps {
  readiness: ProfileReadinessSummary;
  categoriesCount: number;
  occupationsCount: number;
  savedProfileId: string | null;
  offlineFallback: boolean;
}

export function ProfileSummaryCard({
  readiness,
  categoriesCount,
  occupationsCount,
  savedProfileId,
  offlineFallback,
}: ProfileSummaryCardProps) {
  const { t } = useLanguage();

  const stageLabel =
    readiness.readiness_stage === "application_ready"
      ? t.profile.summary.stageReady
      : readiness.readiness_stage === "in_progress"
        ? t.profile.summary.stageInProgress
        : t.profile.summary.stageStarter;

  const stageClass =
    readiness.readiness_stage === "application_ready"
      ? "bg-[#E6F0ED] text-[#14534B]"
      : readiness.readiness_stage === "in_progress"
        ? "bg-[#FAEEDE] text-[#9A4E10]"
        : "bg-[#EFECE3] text-[#525C6E]";

  return (
    <aside className="rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-5 shadow-xs lg:sticky lg:top-24">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#121826]">
          {t.profile.summary.title}
        </h2>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${stageClass}`}>
          {stageLabel}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mt-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-[#525C6E]">
            {t.profile.summary.completion}
          </span>
          <span className="text-xl font-bold tracking-tight text-[#14534B]">
            {readiness.completion_percent}%
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFECE3]">
          <div
            className="h-full rounded-full bg-[#14534B] transition-all duration-300"
            style={{ width: `${readiness.completion_percent}%` }}
          />
        </div>
      </div>

      {/* Quick counts */}
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-[#F9F8F4] p-3">
          <span className="block text-[11px] text-[#525C6E]">
            {t.profile.summary.categoriesSelected}
          </span>
          <span className="mt-0.5 block text-lg font-semibold text-[#121826]">
            {categoriesCount}
            <span className="text-xs font-normal text-[#525C6E]"> / 7</span>
          </span>
        </div>
        <div className="rounded-xl bg-[#F9F8F4] p-3">
          <span className="block text-[11px] text-[#525C6E]">
            {t.profile.summary.occupationsSelected}
          </span>
          <span className="mt-0.5 block text-lg font-semibold text-[#121826]">
            {occupationsCount}
          </span>
        </div>
      </div>

      {/* Document counts */}
      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center justify-between rounded-lg border border-[#E5E2D8] px-3 py-2">
          <span className="text-[#525C6E]">{t.profile.summary.docsAvailable}</span>
          <span className="font-semibold text-[#14534B]">{readiness.documents_available}</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-[#E5E2D8] px-3 py-2">
          <span className="text-[#525C6E]">{t.profile.summary.docsMissing}</span>
          <span className="font-semibold text-[#525C6E]">{readiness.documents_missing}</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-[#E5E2D8] px-3 py-2">
          <span className="text-[#525C6E]">{t.profile.summary.docsExpired}</span>
          <span className="font-semibold text-[#C96A1E]">{readiness.documents_expired}</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-[#E5E2D8] px-3 py-2">
          <span className="text-[#525C6E]">{t.profile.summary.docsMismatch}</span>
          <span className="font-semibold text-[#B42318]">{readiness.documents_mismatch}</span>
        </div>
      </div>

      {/* Warnings */}
      {readiness.warnings.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#F2D9BF] bg-[#FDF6EE] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9A4E10]">
            {t.profile.summary.warningsTitle}
          </p>
          <ul className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#7A3F0E]">
            {readiness.warnings.map((w, idx) => (
              <li key={idx}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Saved success */}
      {savedProfileId && (
        <div className="mt-4 rounded-xl border border-[#BBD6CF] bg-[#EFF5F3] p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14534B]">
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>{t.profile.summary.savedSuccess}</span>
          </div>
          <p className="mt-1 text-[11px] text-[#355A55]">
            {t.profile.summary.profileIdLabel}:{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#14534B]">
              {savedProfileId}
            </code>
          </p>
          <Link
            href={`/schemes?tab=finder&profile_id=${encodeURIComponent(savedProfileId)}`}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#14534B] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0E3D37]"
          >
            <span>Check Matching Schemes</span>
            <ArrowRightIcon className="h-3 w-3" />
          </Link>
        </div>
      )}

      {offlineFallback && (
        <p className="mt-3 rounded-lg bg-[#EFECE3] px-3 py-2 text-[11px] text-[#525C6E]">
          {t.profile.summary.offlineFallbackNotice}
        </p>
      )}

      <div className="mt-4 flex items-start gap-2 border-t border-[#E5E2D8] pt-3 text-[11px] leading-relaxed text-[#525C6E]">
        <ShieldIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14534B]" />
        <span>{t.profile.summary.storageNotice}</span>
      </div>
    </aside>
  );
}
