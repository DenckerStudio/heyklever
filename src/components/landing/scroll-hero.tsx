"use client";

import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { hero } from "@/components/landing/landing-copy";
import { SlatShutterHero } from "@/components/ui/slat-shutter-hero";
import { HERO_FLOW_POSTER, HERO_FLOW_VIDEO } from "@/components/ui/hero-video-cover";

function HeroActions() {
  return (
    <>
      <Link
        href={hero.primaryCta.href}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-black transition hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {hero.primaryCta.label}
      </Link>
      <Link
        href={hero.secondaryCta.href}
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-medium text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
      >
        {hero.secondaryCta.label}
      </Link>
    </>
  );
}

export function WorkspaceMock({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c14]/90 shadow-[0_30px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl"
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
        <span className="ml-3 text-xs text-white/40">Klever workspace</span>
      </div>
      <div className={`grid ${compact ? "grid-cols-1" : "md:grid-cols-[200px_1fr]"}`}>
        <div className={`${compact ? "hidden" : "hidden border-r border-white/10 p-4 md:block"}`}>
          <p className="text-[11px] uppercase tracking-[0.16em] text-white/35">Sources</p>
          <ul className="mt-3 space-y-2 text-sm text-white/70">
            {["Drive / Policies", "OneDrive / SOPs", "Uploaded briefs"].map((item) => (
              <li key={item} className="rounded-lg bg-white/[0.04] px-3 py-2">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-indigo-500/20 px-4 py-3 text-sm text-indigo-50">
            Where is the onboarding SLA for new client pages?
          </div>
          <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-white/80">
            Client pages go live after the knowledge index finishes. Growth includes 3 published pages;
            the answer cites the onboarding SOP and the latest setup note.
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {hero.beats.map((beat) => (
              <span
                key={beat.label}
                className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-white/60"
              >
                <span className="text-indigo-300">{beat.label}</span>
                <span className="mx-1.5 text-white/20">·</span>
                {beat.title}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StaticHero() {
  const reduce = useReducedMotion();

  return (
    <section className="relative overflow-hidden px-6 pb-16 pt-28 sm:pt-32">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[#050508] bg-cover bg-center"
        style={{ backgroundImage: `url("${HERO_FLOW_POSTER}")` }}
      />
      {reduce ? null : (
        <video
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full object-cover md:hidden"
          src={HERO_FLOW_VIDEO}
          poster={HERO_FLOW_POSTER}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/75 to-[#050508]/25" />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-10">
        <div className="max-w-3xl">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-indigo-200/80">{hero.kicker}</p>
          <h1 className="mt-4 text-balance text-[clamp(2.4rem,9vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.04em] text-white">
            {hero.revealTitle[0]}
            <span className="block bg-gradient-to-r from-indigo-300 via-violet-300 to-purple-300 bg-clip-text text-transparent">
              {hero.revealTitle[1]}
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-white/65">{hero.caption}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <HeroActions />
          </div>
        </div>
        <WorkspaceMock compact />
      </div>
    </section>
  );
}

export function ScrollHero() {
  return (
    <>
      <style>{`
        .landing-hero-static { display: block; }
        .landing-hero-scrub { display: none; }
        @media (min-width: 768px) {
          .landing-hero-static { display: none; }
          .landing-hero-scrub { display: block; }
        }
        @media (prefers-reduced-motion: reduce) {
          .landing-hero-static { display: block !important; }
          .landing-hero-scrub { display: none !important; }
        }
      `}</style>
      <div className="landing-hero-static">
        <StaticHero />
      </div>
      <div className="landing-hero-scrub">
        <SlatShutterHero
          cover="video"
          coverVideoSrc={HERO_FLOW_VIDEO}
          coverPosterSrc={HERO_FLOW_POSTER}
          coverTitle={hero.coverTitle}
          revealTitle={hero.revealTitle}
          kicker={hero.kicker}
          caption={hero.caption}
          actions={<HeroActions />}
          revealContent={
            <div className="flex h-full items-start justify-center px-6 pb-[28vh] pt-28 sm:px-10">
              <WorkspaceMock />
            </div>
          }
          slats={8}
          length={2.5}
        />
      </div>
    </>
  );
}
