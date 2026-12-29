"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { LocaleCode, LocalizedText } from "@/types/profile";
import { DICTIONARIES } from "./i18n";
import type { Dictionary } from "./i18n/types";

interface LanguageContextValue {
  locale: LocaleCode;
  setLocale: (next: LocaleCode) => void;
  t: Dictionary;
  pick: (localized: LocalizedText) => string;
}

const STORAGE_KEY = "seva-sathi-locale";

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "mr" || saved === "hi") {
        setLocaleState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // Ignore storage access restrictions.
    }
  }, []);

  const setLocale = (next: LocaleCode) => {
    setLocaleState(next);
    document.documentElement.lang = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  };

  const value: LanguageContextValue = {
    locale,
    setLocale,
    t: DICTIONARIES[locale],
    pick: (localized: LocalizedText) => localized[locale] || localized.en,
  };

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return ctx;
}
