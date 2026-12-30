"use client";

import React, { Suspense } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { StarkWorkspace } from "@/components/StarkWorkspace";
import { Loading, PageIntro } from "@/components/ui";

export default function StarkPage() {
  const { u } = useLanguage();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={"STARK AI"} lead={u("starkLead")} />
      <Suspense fallback={<Loading />}>
        <StarkWorkspace />
      </Suspense>
    </div>
  );
}
