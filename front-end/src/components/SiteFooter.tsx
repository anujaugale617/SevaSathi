"use client";

import React from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { BrandMark } from "./Icons";

export function SiteFooter() {
  const { t } = useLanguage();
  return (
    <footer className="border-t border-[#E5E2D8] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-6 w-6 shrink-0" />
          <p className="text-sm font-medium text-[#121826]">{t.footer.line}</p>
        </div>
        <p className="text-xs text-[#525C6E]">{t.footer.privacy}</p>
      </div>
    </footer>
  );
}
