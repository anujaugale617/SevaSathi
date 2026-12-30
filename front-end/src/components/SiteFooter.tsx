"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/LanguageContext";

const FILM_SOURCE = "https://commons.wikimedia.org/wiki/File:Weed_Invaders_-_Saving_India%27s_Backwaters.webm";

export function SiteFooter() {
  const { t, u } = useLanguage();
  const link = "inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4";
  const creditLink = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink";
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto max-w-6xl space-y-2 px-4 pb-24 pt-8 text-base sm:px-6">
        <p className="font-semibold text-ink">{t.brand.name}</p>
        <p className="max-w-2xl text-ink-muted">{u("footNote")}</p>
        <div className="flex flex-wrap gap-x-6">
          <Link href="/apply" className={link}>{u("applyTitle")}</Link>
          <Link href="/readiness" className={link}>{u("checklistLink")}</Link>
          <Link href="/csc" className={link}>{u("helperLink")}</Link>
          <Link href="/credits" className={link}>{u("creditsTitle")}</Link>
        </div>
        {/* The homepage film's licence requires this credit. Do not remove it. */}
        <section aria-labelledby="media-credits" className="!mt-6 border-t border-line pt-5 text-sm text-ink-muted">
          <h2 id="media-credits" className="font-semibold text-ink">{u("mediaCredits")}</h2>
          <p lang="en" className="mt-2">Film: Oxlaey, edited, CC BY-SA 3.0</p>
          <div className="flex flex-wrap gap-x-6">
            <a href={FILM_SOURCE} target="_blank" rel="noopener noreferrer" className={creditLink}>
              {u("mediaSource")}<span className="sr-only"> ({u("opensNew")})</span>
            </a>
            <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer" className={creditLink}>
              {u("mediaLicence")}: CC BY-SA 3.0<span className="sr-only"> ({u("opensNew")})</span>
            </a>
          </div>
        </section>
      </div>
    </footer>
  );
}
