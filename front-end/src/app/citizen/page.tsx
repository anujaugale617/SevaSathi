"use client";

import React from "react";
import Link from "next/link";
import { FALLBACK_METADATA } from "@/lib/constants";
import { useLanguage } from "@/lib/LanguageContext";
import { CitizenTypeGrid } from "@/components/CitizenTypeGrid";
import { ArrowRightIcon, CheckCircleIcon, ShieldIcon } from "@/components/Icons";

export default function CitizenPage() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-2xl animate-fade-up">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#14534B]">
          {t.citizenHub.eyebrow}
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#121826] sm:text-4xl">
          {t.citizenHub.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[#525C6E]">
          {t.citizenHub.lead}
        </p>
        <Link
          href="/profile"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#14534B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0E3D37]"
        >
          {t.citizenHub.launchFullProfile}
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>

      {/* Info row */}
      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#BBD6CF] bg-[#EFF5F3] p-6">
          <div className="flex items-center gap-2 text-[#14534B]">
            <ShieldIcon className="h-5 w-5" />
            <h2 className="text-base font-semibold">{t.citizenHub.privacyTitle}</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#2A534C]">
            {t.citizenHub.privacyBody}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-6">
          <h2 className="text-base font-semibold text-[#121826]">
            {t.citizenHub.whatIncludedTitle}
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-[#525C6E]">
            {[
              t.citizenHub.item1,
              t.citizenHub.item2,
              t.citizenHub.item3,
              t.citizenHub.item4,
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#14534B]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Quick-start category selector */}
      <section className="mt-12">
        <h2 className="text-xl font-bold tracking-tight text-[#121826]">
          {t.citizenHub.chooseCategoryTitle}
        </h2>
        <p className="mt-1 text-sm text-[#525C6E]">
          {t.citizenHub.chooseCategoryHint}
        </p>
        <div className="mt-6">
          <CitizenTypeGrid categories={FALLBACK_METADATA.citizen_categories} />
        </div>
      </section>
    </div>
  );
}
