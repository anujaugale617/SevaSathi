"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { fetchSchemes } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import { useLoad } from "@/lib/useLoad";
import { ArrowRightIcon, ChatIcon, CheckCircleIcon, DocumentCheckIcon, PersonIcon, ShieldIcon } from "@/components/Icons";
import { LoadError } from "@/components/LoadError";
import { PersonPhoto } from "@/components/PersonPhoto";
import { Loading, secondaryBtn } from "@/components/ui";

const EXAMPLES = ["pm-kisan", "ab-pmjay-vay-vandana", "pmmvy"];

const hero = {
  title: {
    en: ["Your Benefits.", "Your Documents.", "Your Next Step."],
    hi: ["आपके लाभ।", "आपके दस्तावेज़।", "आपका अगला कदम।"],
    mr: ["तुमचे लाभ.", "तुमची कागदपत्रे.", "तुमचे पुढचे पाऊल."],
  },
  tagline: {
    en: "Stop guessing scheme rules. Walk in ready.",
    hi: "योजना के नियमों का अंदाज़ा लगाना छोड़ें। पूरी तैयारी के साथ जाएँ।",
    mr: "योजनेच्या नियमांचा अंदाज लावणे थांबवा. पूर्ण तयारीने जा.",
  },
  play: { en: "Play video", hi: "वीडियो चलाएँ", mr: "व्हिडिओ सुरू करा" },
  pause: { en: "Pause video", hi: "वीडियो रोकें", mr: "व्हिडिओ थांबवा" },
};

/** Silent background film. Its licence credit is in SiteFooter and must stay there. It waits for a tap if the visitor prefers less motion or is saving data. */
function HeroFilm({ playLabel, pauseLabel }: { playLabel: string; pauseLabel: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const play = () => {
    const el = video.current;
    if (!el) return;
    if (!el.src) el.src = window.innerWidth < 768 ? "/video/india-854.mp4" : "/video/india-1280.mp4";
    el.muted = true;
    // If the browser refuses, the still picture and the play button remain.
    el.play().catch(() => undefined);
  };

  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) play();
  }, []);

  return (
    <>
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        poster="/video/india-poster.webp"
        aria-hidden="true"
        tabIndex={-1}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute inset-x-0 top-0 -z-20 h-72 w-full object-cover object-[72%_50%] sm:h-full"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 -z-10 h-72 bg-linear-to-t from-[#082b26] to-transparent to-45% sm:h-full sm:bg-linear-to-r sm:from-[#082b26]/95 sm:from-20% sm:via-[#082b26]/70 sm:via-45% sm:to-transparent sm:to-85%"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 px-4 pb-4 sm:px-6 [&>*]:pointer-events-auto">
          <button
            type="button"
            onClick={() => (playing ? video.current?.pause() : play())}
            aria-label={playing ? pauseLabel : playLabel}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/70 bg-black/40 transition-colors hover:bg-black/60"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
              <path d={playing ? "M6 4h3v12H6zM11 4h3v12h-3z" : "M6.5 4v12l9.500-6z"} />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
}

export default function HomePage() {
  const { locale, pick, t, u } = useLanguage();
  const { data, error, reload } = useLoad(useCallback(() => fetchSchemes(locale), [locale]));
  const schemes = data?.schemes.filter((s) => EXAMPLES.includes(s.id));

  const steps = [
    [u("how1"), u("how1Body")],
    [u("how2"), u("how2Body")],
    [u("how3"), u("how3Body")],
  ];
  const tools = [
    { href: "/schemes?tab=finder", title: u("allCheck"), body: u("allCheckBody"), Icon: CheckCircleIcon },
    { href: "/apply", title: u("applyTitle"), body: u("allApplyBody"), Icon: DocumentCheckIcon },
    { href: "/readiness", title: u("allHelp"), body: u("allHelpBody"), Icon: PersonIcon },
  ];

  return (
    <>
      <section className="relative isolate flex min-h-[34rem] items-end overflow-hidden bg-[#082b26] text-white sm:min-h-[min(44rem,calc(100svh-4rem))] sm:items-center">
        <HeroFilm playLabel={hero.play[locale]} pauseLabel={hero.pause[locale]} />
        <div className="animate-fade-up mx-auto w-full max-w-6xl px-4 pb-24 pt-72 sm:px-6 sm:py-24">
          <h1 className="max-w-2xl">
            <span className="block text-lg font-semibold tracking-wide">{t.brand.name}</span>
            {hero.title[locale].map((line) => (
              <span key={line} className="block text-4xl font-bold leading-tight tracking-tight sm:text-6xl sm:leading-[1.12]">{line}</span>
            ))}
          </h1>
          <p className="mt-5 max-w-xl text-xl font-semibold leading-snug text-[#ffc98f] sm:text-2xl">{hero.tagline[locale]}</p>
          <p className="mt-4 max-w-xl text-lg leading-relaxed">{u("heroLead")}</p>
          <Link
            href="/schemes"
            className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-brand transition-colors hover:bg-brand-soft"
          >
            {u("browseSchemes")}
            <ArrowRightIcon />
          </Link>
          <p className="mt-6 flex max-w-xl items-start gap-2 text-base">
            <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0" />
            {u("heroNote")}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6">
        <section>
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">{u("howTitle")}</h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {steps.map(([title, body], i) => (
              <li key={i} className="reveal border-t-2 border-brand pt-4">
                <h3 className="text-lg font-semibold text-ink">{i + 1}. {title}</h3>
                <p className="mt-1 leading-relaxed text-ink-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="mb-6 text-2xl font-bold text-ink sm:text-3xl">{u("examplesTitle")}</h2>
          {error ? <LoadError message={error} onRetry={reload} /> : !schemes ? <Loading /> : (
            <div className="grid gap-5 md:grid-cols-3">
              {schemes.map((s) => (
                <Link key={s.id} href={`/apply?scheme=${s.id}`} className="reveal block">
                  <div className="lift h-full overflow-hidden rounded-2xl border border-line bg-white hover:border-brand">
                    <PersonPhoto scheme={s.id} className="h-48" sizes="(min-width: 768px) 360px, 100vw" />
                    <div className="p-5">
                      <h3 className="text-lg font-semibold text-ink">{pick(s.name)}</h3>
                      <p className="mt-2 leading-relaxed text-ink-muted">{pick(s.benefits)}</p>
                      <p className="mt-3 inline-flex items-center gap-2 font-semibold text-brand">{u("applyGuide")}<ArrowRightIcon /></p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
          <Link href="/schemes" className={`${secondaryBtn} mt-6`}>{u("seeAll")}</Link>
        </section>

        <section className="grid items-center gap-8 lg:grid-cols-2">
          <PersonPhoto photo="vendor-man" className="reveal h-64 rounded-3xl sm:h-96" sizes="(min-width: 1024px) 550px, 100vw" />
          <div>
            <h2 className="text-2xl font-bold text-ink sm:text-3xl">{u("allTitle")}</h2>
            <ul className="mt-4 divide-y divide-line">
              {tools.map(({ href, title, body, Icon }) => (
                <li key={href}>
                  <Link href={href} className="group flex items-center gap-4 py-4">
                    <Icon className="h-7 w-7 shrink-0 text-accent" />
                    <span className="flex-1">
                      <span className="block text-lg font-semibold text-ink group-hover:text-brand">{title}</span>
                      <span className="block text-ink-muted">{body}</span>
                    </span>
                    <ArrowRightIcon className="h-5 w-5 shrink-0 text-brand transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="reveal grid overflow-hidden rounded-3xl bg-brand text-white md:grid-cols-[1.4fr_1fr]">
          <div className="p-6 sm:p-10">
            <h2 className="text-2xl font-bold sm:text-3xl">{u("starkTitle")}</h2>
            <p className="mt-2 text-lg leading-relaxed">{u("starkBody")}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/stark"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-semibold text-brand transition-colors hover:bg-brand-soft"
              >
                <ChatIcon />
                {u("talkTab")}
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-stark-chat"))}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-white px-5 font-semibold text-white transition-colors hover:bg-white/10"
              >
                {u("askStark")}
              </button>
            </div>
          </div>
          <PersonPhoto photo="harvest" className="h-56 md:h-full" sizes="(min-width: 768px) 450px, 100vw" />
        </section>
      </div>
    </>
  );
}
