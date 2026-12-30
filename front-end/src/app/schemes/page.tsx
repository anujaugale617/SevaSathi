"use client";

import React, { Suspense } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { SchemeFinder } from "@/components/SchemeFinder";
import { Loading, PageIntro } from "@/components/ui";

export default function SchemesPage() {
  const { u } = useLanguage();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("schemesTitle")} lead={u("schemesLead")} />
      <Suspense fallback={<Loading />}>
        <SchemeFinder />
      </Suspense>
    </div>
  );
}
