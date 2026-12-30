"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { LocaleCode, LocalizedText } from "@/types/profile";
import { DICTIONARIES } from "./i18n";
import type { Dictionary } from "./i18n/types";
import { uiText, type UiKey } from "./i18n/ui";

interface LanguageContextValue {
  locale: LocaleCode;
  /** False until the saved language has been read, so pages do not load twice. */
  ready: boolean;
  setLocale: (next: LocaleCode) => void;
  t: Dictionary;
  u: (key: UiKey) => string;
  pick: (localized: LocalizedText) => string;
}

const STORAGE_KEY = "seva-sathi-locale";

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>("en");
  const [ready, setReady] = useState(false);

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
    setReady(true);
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
    ready,
    setLocale,
    t: DICTIONARIES[locale],
    u: (key) => uiText(locale, key),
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
