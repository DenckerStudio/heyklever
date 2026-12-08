"use client";

import { Marquee } from "@/components/ui/marquee";
import { integrations } from "@/components/landing/landing-copy";
import { Reveal } from "@/components/landing/reveal";

function Chip({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-white/70">
      {name}
    </span>
  );
}

export function IntegrationsMarquee() {
  return (
    <section className="landing-marquee relative py-16 sm:py-20" aria-label="Integrations">
      <Reveal>
        <p className="mb-8 text-center text-xs font-medium uppercase tracking-[0.22em] text-white/40">
          Connects to the tools your team already uses
        </p>
      </Reveal>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#050508] to-transparent sm:w-24" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#050508] to-transparent sm:w-24" />
        <Marquee pauseOnHover className="[--duration:36s] [--gap:0.75rem] motion-reduce:![animation-play-state:paused]">
          {integrations.map((name) => (
            <Chip key={name} name={name} />
          ))}
        </Marquee>
        <Marquee
          reverse
          pauseOnHover
          className="mt-3 [--duration:42s] [--gap:0.75rem] motion-reduce:![animation-play-state:paused]"
        >
          {[...integrations].reverse().map((name) => (
            <Chip key={name} name={name} />
          ))}
        </Marquee>
      </div>
    </section>
  );
}
