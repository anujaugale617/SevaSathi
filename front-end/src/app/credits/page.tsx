"use client";

import React from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { PHOTOS, type PhotoId } from "@/lib/photos";
import { PersonPhoto } from "@/components/PersonPhoto";
import { PageIntro, card } from "@/components/ui";

export default function CreditsPage() {
  const { u } = useLanguage();
  const link = "inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4";
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("creditsTitle")} lead={u("creditsLead")} />
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(PHOTOS) as PhotoId[]).map((id) => {
          const p = PHOTOS[id];
          return (
            <li key={id} className={card}>
              <PersonPhoto photo={id} className="h-44 rounded-xl" sizes="(min-width: 640px) 360px, 100vw" />
              <div lang="en" className="mt-3 break-words">
                <a href={p.page} target="_blank" rel="noopener noreferrer" className={link}>{p.title}</a>
                <p className="text-ink-muted">{p.author}</p>
                <a href={p.licenseUrl} target="_blank" rel="noopener noreferrer" className={link}>{p.license}</a>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
