"use client";

import React, { Suspense } from "react";
import { StarkWorkspace } from "@/components/StarkWorkspace";

export default function StarkPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#14534B]">
          Phase 3 · STARK AI & Document Intelligence
        </span>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#121826] sm:text-4xl">
          STARK AI — Your Personal Application Architect
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#525C6E] sm:text-base">
          Transform any verified scheme into a personalized blueprint with
          document dependencies, consistency checks, preparation order, and
          multilingual support.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#E5E2D8] bg-white p-8 text-sm text-[#525C6E]">
            Loading STARK AI Workspace...
          </div>
        }
      >
        <StarkWorkspace />
      </Suspense>
    </div>
  );
}
