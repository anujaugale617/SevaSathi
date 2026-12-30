"use client";

import React, { Suspense } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { ApplyGuide } from "@/components/ApplyGuide";
import { Loading, PageIntro } from "@/components/ui";

export default function ApplyPage() {
  const { u } = useLanguage();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("applyTitle")} lead={u("applyLead")} />
      <Suspense fallback={<Loading />}>
        <ApplyGuide />
      </Suspense>
    </div>
  );
}
