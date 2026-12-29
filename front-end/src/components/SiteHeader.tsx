"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/LanguageContext";
import { BrandMark, CloseIcon, MenuIcon } from "./Icons";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { href: "/", label: t.nav.home },
    { href: "/citizen", label: t.nav.citizen },
    { href: "/profile", label: t.nav.profile },
    { href: "/schemes", label: t.nav.schemes },
    { href: "/stark", label: t.nav.stark },
    { href: "/readiness", label: t.nav.readiness },
    { href: "/csc", label: t.nav.csc },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E2D8]/90 bg-[#F9F8F4]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14534B] rounded-lg"
          onClick={() => setMenuOpen(false)}
        >
          <BrandMark className="h-8 w-8 shrink-0" />
          <div className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-[#121826]">
              {t.brand.name}
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-[#525C6E]">
              {t.brand.phaseBadge}
            </span>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#E6F0ED] text-[#14534B]"
                    : "text-[#525C6E] hover:bg-[#EFECE3] hover:text-[#121826]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <LanguageSwitcher />
          <Link
            href="/profile"
            className="inline-flex items-center rounded-full bg-[#14534B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0E3D37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14534B] focus-visible:ring-offset-2"
          >
            {t.nav.startProfile}
          </Link>
        </div>

        {/* Mobile controls */}
        <div className="flex items-center gap-2 md:hidden">
          <LanguageSwitcher compact />
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E2D8] bg-white text-[#121826]"
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="border-t border-[#E5E2D8] bg-[#FFFFFF] px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile Primary">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#E6F0ED] text-[#14534B]"
                      : "text-[#121826] hover:bg-[#F9F8F4]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/profile"
              onClick={() => setMenuOpen(false)}
              className="mt-2 inline-flex justify-center rounded-xl bg-[#14534B] px-4 py-2.5 text-sm font-medium text-white"
            >
              {t.nav.startProfile}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
