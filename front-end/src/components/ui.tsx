"use client";

import React from "react";
import { useLanguage } from "@/lib/LanguageContext";
import type { UiKey } from "@/lib/i18n/ui";
import type { ConditionResult, EligibilityOutcome } from "@/types/scheme";
import type { DocumentStatus } from "@/types/profile";
import { CheckCircleIcon, CloseIcon, QuestionIcon } from "./Icons";

const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2 text-base font-semibold transition duration-200 active:scale-[0.97] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-60";
export const primaryBtn = `${button} bg-brand text-white hover:bg-brand-hover`;
export const secondaryBtn = `${button} border border-brand bg-white text-brand hover:bg-surface-tint`;
export const plainBtn = `${button} px-3 text-ink-muted underline-offset-4 hover:text-ink hover:underline`;
export const card = "rounded-2xl border border-line bg-white p-5 sm:p-6";
export const inputCls =
  "mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-field bg-white px-3.5 py-2.5 text-base text-ink aria-invalid:border-danger";

export function PageIntro({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="no-print animate-fade-up mb-8 max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
      <p className="mt-2 text-lg leading-relaxed text-ink-muted">{lead}</p>
    </div>
  );
}

export function Loading() {
  const { u } = useLanguage();
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">{u("loading")}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-36 animate-pulse rounded-2xl bg-line/70 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

const TONES = {
  good: "border-brand/30 bg-brand-soft text-brand",
  warn: "border-accent/30 bg-accent-soft text-accent-ink",
  bad: "border-danger/30 bg-danger-soft text-danger",
};

/** Status is always shown as an icon plus words, never by colour alone. */
export function StatusBadge({ status }: { status: EligibilityOutcome | ConditionResult | DocumentStatus | "not_declared" }) {
  const { u } = useLanguage();
  const tone =
    status === "eligible" || status === "PASS" || status === "available"
      ? "good"
      : status === "not_eligible" || status === "FAIL" || status === "missing"
        ? "bad"
        : "warn";
  const Icon = tone === "good" ? CheckCircleIcon : tone === "bad" ? CloseIcon : QuestionIcon;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${TONES[tone]}`}>
      <Icon className="h-4 w-4 shrink-0" />
      {u(status as UiKey)}
    </span>
  );
}

export function Notice({ tone = "good", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return <div className={`rounded-2xl border px-4 py-3 text-base leading-relaxed ${TONES[tone]}`}>{children}</div>;
}

export function PortalLink({ url, label, className = "" }: { url: string; label?: string; className?: string }) {
  const { u } = useLanguage();
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4 hover:text-brand-hover ${className}`}
    >
      {label ?? u("officialPortal")}
      <span className="sr-only"> ({u("opensNew")})</span>
      <span aria-hidden="true">&nbsp;↗</span>
    </a>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange, label }: {
  tabs: Array<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="no-print flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`min-h-11 cursor-pointer rounded-full border px-4 py-2 text-base font-semibold ${
            active === tab.id ? "border-brand bg-brand text-white" : "border-field bg-white text-ink hover:border-brand"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
