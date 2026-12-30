"use client";

import React from "react";
import type { LocaleCode } from "@/types/profile";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { useLanguage } from "@/lib/LanguageContext";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLanguage();
  return (
    <select
      aria-label={t.nav.languageLabel}
      value={locale}
      onChange={(e) => setLocale(e.target.value as LocaleCode)}
      className="min-h-11 cursor-pointer rounded-full border border-field bg-white px-3 text-base font-medium text-ink"
    >
      {LOCALE_OPTIONS.map((opt) => (
        <option key={opt.code} value={opt.code}>
          {opt.nativeLabel}
        </option>
      ))}
    </select>
  );
}
