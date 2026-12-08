"use client";

import { Marquee, MarqueeEdge } from "@/components/ui/marquee";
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
    <section className="relative py-16 sm:py-20" aria-label="Integrations">
      <Reveal>
        <p className="mb-8 text-center text-xs font-medium uppercase tracking-[0.22em] text-white/40">
          Connects to the tools your team already uses
        </p>
      </Reveal>
      <div className="relative">
        <MarqueeEdge side="left" />
        <MarqueeEdge side="right" />
        <Marquee pauseOnHover className="[--duration:36s] [--gap:0.75rem]">
          {integrations.map((name) => (
            <Chip key={name} name={name} />
          ))}
        </Marquee>
        <Marquee
          reverse
          pauseOnHover
          className="mt-3 [--duration:42s] [--gap:0.75rem]"
        >
          {[...integrations].reverse().map((name) => (
            <Chip key={name} name={name} />
          ))}
        </Marquee>
      </div>
    </section>
  );
}
