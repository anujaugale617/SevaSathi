"use client";

import React, { Suspense } from "react";
import { ReadinessWorkspace } from "@/components/ReadinessWorkspace";

export default function ReadinessPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="no-print mb-8 max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#14534B]">
          Phase 4 · Application Readiness & Advanced Assistance
        </span>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#121826] sm:text-4xl">
          Ready-to-Apply Checklist & Assisted Mode
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#525C6E] sm:text-base">
          Prioritized prerequisites, printable/downloadable reports, error
          prevention, verified-only deadlines, EN/MR/HI voice assistance, and
          consent-scoped CSC/family access.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#E5E2D8] bg-white p-8 text-sm text-[#525C6E]">
            Loading Readiness Workspace...
          </div>
        }
      >
        <ReadinessWorkspace />
      </Suspense>
    </div>
  );
}
