"use client";

import React from "react";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { useLanguage } from "@/lib/LanguageContext";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t.nav.languageLabel}
      className="inline-flex items-center rounded-full border border-[#E5E2D8] bg-[#FFFFFF] p-0.5 shadow-xs"
    >
      {LOCALE_OPTIONS.map((opt) => {
        const active = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLocale(opt.code)}
            aria-pressed={active}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
              active
                ? "bg-[#14534B] text-white shadow-xs"
                : "text-[#525C6E] hover:text-[#121826]"
            } ${compact ? "px-2 text-[11px]" : ""}`}
          >
            {opt.code === "en" ? "EN" : opt.nativeLabel}
          </button>
        );
      })}
    </div>
  );
}
