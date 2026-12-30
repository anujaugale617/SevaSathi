"use client";

import React, { Suspense } from "react";
import { useLanguage } from "@/lib/LanguageContext";
import { ProfileWizard } from "@/components/ProfileWizard";
import { Loading, PageIntro } from "@/components/ui";

export default function ProfilePage() {
  const { u } = useLanguage();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title={u("profileTitle")} lead={u("profileLead")} />
      <Suspense fallback={<Loading />}>
        <ProfileWizard />
      </Suspense>
    </div>
  );
}
