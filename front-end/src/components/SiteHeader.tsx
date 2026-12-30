"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/LanguageContext";
import { BrandMark, CloseIcon, MenuIcon, PersonIcon } from "./Icons";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader() {
  const pathname = usePathname();
  const { t, u } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);

  const links = [
    { href: "/", label: t.nav.home },
    { href: "/schemes", label: t.nav.schemes },
    { href: "/stark", label: t.nav.stark },
  ];
  const onProfile = pathname === "/profile";
  const close = () => setMenuOpen(false);
  const current = (href: string) => (pathname === href ? ("page" as const) : undefined);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        {u("skip")}
      </a>
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" onClick={close} className="flex min-h-11 items-center gap-2 rounded-lg">
          <BrandMark className="h-11 shrink-0" />
          <span className="whitespace-nowrap font-semibold text-ink">{t.brand.name}</span>
        </Link>
        <div className="flex items-center gap-2 lg:gap-3">
          <nav className="hidden items-center gap-1 lg:flex" aria-label={u("mainNav")}>
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current(item.href)}
                className={`relative inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-4 text-base font-medium transition-colors after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:rounded-full ${
                  current(item.href) ? "text-brand after:bg-brand" : "text-ink hover:bg-line/60"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <LanguageSwitcher />
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? u("menuClose") : u("menuOpen")}
            aria-expanded={menuOpen}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-field bg-white text-ink lg:hidden"
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          {/* Too narrow for this on phones, where the profile leads the menu instead. */}
          <Link
            href="/profile"
            onClick={close}
            aria-current={current("/profile")}
            className={`hidden min-h-11 items-center gap-2 whitespace-nowrap rounded-full border border-brand py-1 pl-1.5 pr-4 text-base font-semibold transition-colors sm:inline-flex lg:ml-2 ${
              onProfile ? "bg-brand text-white" : "bg-white text-brand hover:bg-surface-tint"
            }`}
          >
            <span className={`flex h-8 w-8 items-center justify-center rounded-full ${onProfile ? "bg-white text-brand" : "bg-brand text-white"}`}>
              <PersonIcon />
            </span>
            {t.nav.profile}
          </Link>
        </div>
      </div>
      {menuOpen && (
        <nav className="animate-fade-up flex flex-col gap-1 border-t border-line bg-white px-4 py-3 lg:hidden" aria-label={u("mainNav")}>
          {[{ href: "/profile", label: t.nav.profile }, ...links].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={close}
              aria-current={current(item.href)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-lg border-l-4 px-4 text-base font-medium ${
                current(item.href) ? "border-brand bg-brand-soft text-brand" : "border-transparent text-ink hover:bg-line/60"
              } ${item.href === "/profile" ? "sm:hidden" : ""}`}
            >
              {item.href === "/profile" && <PersonIcon />}
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      <div aria-hidden="true" className="toran no-print" />
    </header>
  );
}
