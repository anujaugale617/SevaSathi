"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { ModuleStatusItem } from "@/types/profile";
import { FALLBACK_METADATA } from "@/lib/constants";
import { fetchModuleStatuses } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { CitizenTypeGrid } from "@/components/CitizenTypeGrid";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  DeskIcon,
  DocumentCheckIcon,
  ShieldIcon,
} from "@/components/Icons";

export default function HomePage() {
  const { locale, t } = useLanguage();
  const [modules, setModules] = useState<ModuleStatusItem[]>([]);

  useEffect(() => {
    let active = true;
    fetchModuleStatuses(locale)
      .then((data) => {
        if (active) setModules(data);
      })
      .catch(() => {
        if (active) {
          setModules([
            {
              id: "citizen_profile",
              name: "Universal Citizen Profile",
              phase: 1,
              status: "active",
              description: "7 categories, multiple occupations, EN/MR/HI foundation.",
              metadata: {},
            },
            {
              id: "document_validation",
              name: "Document Validation",
              phase: 1,
              status: "foundation_active",
              description: "Status & conflict checks without storing raw ID numbers.",
              metadata: {},
            },
            {
              id: "scheme_catalog",
              name: "JSON Scheme Catalog",
              phase: 2,
              status: "scaffold_ready",
              description: "Awaiting verified government scheme records.",
              metadata: {},
            },
            {
              id: "eligibility_engine",
              name: "Rule-Based Eligibility Engine",
              phase: 2,
              status: "scaffold_ready",
              description: "Deterministic Python rule evaluation interface.",
              metadata: {},
            },
            {
              id: "stark_ai",
              name: "STARK AI",
              phase: 2,
              status: "scaffold_ready",
              description: "Gemini API (google-genai) plain-language prompt layer.",
              metadata: {},
            },
            {
              id: "database",
              name: "Persistent Database Integration",
              phase: 2,
              status: "awaiting_approval",
              description: "Repository contracts prepared for SQLite/PostgreSQL.",
              metadata: {},
            },
          ]);
        }
      });
    return () => {
      active = false;
    };
  }, [locale]);

  const statusBadge = (status: string) => {
    switch (status) {
      case "active":
      case "foundation_active":
        return "bg-[#E6F0ED] text-[#14534B]";
      case "awaiting_approval":
        return "bg-[#FAEEDE] text-[#9A4E10]";
      default:
        return "bg-[#EFECE3] text-[#525C6E]";
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="civic-grid-bg border-b border-[#E5E2D8]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-[#BBD6CF] bg-[#FFFFFF] px-3.5 py-1 text-xs font-semibold text-[#14534B] shadow-xs">
              <span className="h-2 w-2 rounded-full bg-[#C96A1E]" />
              {t.home.eyebrow}
            </span>

            <h1 className="animate-fade-up animate-delay-1 mt-6 text-4xl font-bold tracking-tight text-[#121826] sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
              {t.home.heroTitle}
            </h1>

            <p className="animate-fade-up animate-delay-2 mt-5 max-w-2xl text-base leading-relaxed text-[#525C6E] sm:text-lg">
              {t.home.heroLead}
            </p>

            <div className="animate-fade-up animate-delay-3 mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-full bg-[#14534B] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#0E3D37] hover:shadow"
              >
                {t.home.primaryCta}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/csc"
                className="inline-flex items-center gap-2 rounded-full border border-[#D8D4C8] bg-[#FFFFFF] px-6 py-3 text-sm font-semibold text-[#121826] transition-all hover:border-[#14534B]/40 hover:bg-[#EFF5F3]"
              >
                <DeskIcon className="h-4 w-4 text-[#14534B]" />
                {t.home.secondaryCta}
              </Link>
            </div>

            <div className="mt-6 flex items-center gap-2 text-xs text-[#525C6E]">
              <ShieldIcon className="h-4 w-4 shrink-0 text-[#14534B]" />
              <span>{t.home.trustNote}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Journey */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold tracking-tight text-[#121826] sm:text-3xl">
            {t.home.journeyTitle}
          </h2>
          <p className="mt-2 text-sm text-[#525C6E] sm:text-base">
            {t.home.journeySubtitle}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            { num: "01", title: t.home.step1Title, body: t.home.step1Body, icon: CheckCircleIcon },
            { num: "02", title: t.home.step2Title, body: t.home.step2Body, icon: DocumentCheckIcon },
            { num: "03", title: t.home.step3Title, body: t.home.step3Body, icon: ArrowRightIcon },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5F3] text-[#14534B]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#C96A1E]">
                    {step.num}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#121826]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#525C6E]">
                  {step.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Exact 7 Citizen Categories */}
      <section className="border-y border-[#E5E2D8] bg-[#F4F2EC]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#121826] sm:text-3xl">
              {t.home.categoriesTitle}
            </h2>
            <p className="mt-2 text-sm text-[#525C6E] sm:text-base">
              {t.home.categoriesSubtitle}
            </p>
          </div>
          <div className="mt-8">
            <CitizenTypeGrid categories={FALLBACK_METADATA.citizen_categories} />
          </div>
        </div>
      </section>

      {/* Dual Entry: Citizen vs CSC */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#121826] sm:text-3xl">
          {t.home.entryTitle}
        </h2>
        <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Link
            href="/citizen"
            className="group rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-7 transition-all hover:border-[#14534B]/40 hover:shadow-md"
          >
            <h3 className="text-lg font-semibold text-[#121826]">
              {t.home.citizenCardTitle}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#525C6E]">
              {t.home.citizenCardBody}
            </p>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#14534B]">
              {t.home.citizenCardCta}
              <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            href="/csc"
            className="group rounded-2xl border border-[#14534B]/25 bg-[#14534B] p-7 text-white transition-all hover:bg-[#0E3D37] hover:shadow-md"
          >
            <h3 className="text-lg font-semibold">{t.home.cscCardTitle}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              {t.home.cscCardBody}
            </p>
            <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F4B179]">
              {t.home.cscCardCta}
              <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </section>

      {/* Architecture Readiness Strip */}
      <section className="border-t border-[#E5E2D8] bg-[#FFFFFF]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="max-w-xl">
            <h2 className="text-xl font-bold tracking-tight text-[#121826] sm:text-2xl">
              {t.home.architectureTitle}
            </h2>
            <p className="mt-1.5 text-sm text-[#525C6E]">
              {t.home.architectureSubtitle}
            </p>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => (
              <div
                key={mod.id}
                className="rounded-xl border border-[#E5E2D8] bg-[#F9F8F4] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#121826]">
                    {mod.name}
                  </h3>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadge(
                      mod.status
                    )}`}
                  >
                    {mod.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#525C6E]">
                  {mod.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
