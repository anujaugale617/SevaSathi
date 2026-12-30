"use client";

import React, { Suspense } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { ReadinessWorkspace } from "@/components/ReadinessWorkspace";
import { Loading, PageIntro } from "@/components/ui";

export default function ReadinessPage() {
  const { u } = useLanguage();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("checklistTitle")} lead={u("checklistLead")} />
      <Suspense fallback={<Loading />}>
        <ReadinessWorkspace />
      </Suspense>
    </div>
  );
}
