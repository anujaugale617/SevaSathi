"use client";

import React, { Suspense } from "react";
import { SchemeFinder } from "@/components/SchemeFinder";

export default function SchemesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#14534B]">
          Phase 2 · Scheme Discovery & Verification
        </span>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#121826] sm:text-4xl">
          Scheme Discovery & Eligibility Engine
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#525C6E] sm:text-base">
          Explore traceable Central schemes sourced from myScheme and official
          portals. Every condition is evaluated deterministically as PASS, FAIL,
          or UNKNOWN in Python.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#E5E2D8] bg-white p-8 text-sm text-[#525C6E]">
            Loading Scheme Finder...
          </div>
        }
      >
        <SchemeFinder />
      </Suspense>
    </div>
  );
}
