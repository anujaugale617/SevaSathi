"use client";

import React from "react";
import Link from "next/link";
import type { CitizenCategoryMeta } from "@/types/profile";
import { useLanguage } from "@/lib/LanguageContext";
import { ArrowRightIcon, CategoryIcon } from "./Icons";

interface CitizenTypeGridProps {
  categories: CitizenCategoryMeta[];
  mode?: "citizen" | "csc_operator";
  cscCode?: string;
}

export function CitizenTypeGrid({
  categories,
  mode = "citizen",
  cscCode,
}: CitizenTypeGridProps) {
  const { pick, t } = useLanguage();

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {categories.map((cat) => {
        const params = new URLSearchParams({ category: cat.id });
        if (mode === "csc_operator") params.set("mode", "csc_operator");
        if (cscCode?.trim()) params.set("csc", cscCode.trim());

        return (
          <Link
            key={cat.id}
            href={`/profile?${params.toString()}`}
            className="group flex flex-col justify-between rounded-2xl border border-[#E5E2D8] bg-[#FFFFFF] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#14534B]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14534B]"
          >
            <div>
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5F3] text-[#14534B] transition-colors group-hover:bg-[#14534B] group-hover:text-white">
                <CategoryIcon id={cat.id} className="h-5 w-5" />
              </div>
              <h3 className="text-[15px] font-semibold leading-snug text-[#121826]">
                {pick(cat.label)}
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#525C6E]">
                {pick(cat.description)}
              </p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-[#14534B]">
              <span>{t.home.categoryAction}</span>
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
