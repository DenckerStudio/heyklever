"use client";

import { NumberTicker } from "@/components/ui/number-ticker";
import { stats } from "@/components/landing/landing-copy";
import { Reveal } from "@/components/landing/reveal";

export function StatsBand() {
  return (
    <section className="relative px-4 py-16 sm:px-6 sm:py-24" aria-label="Proof in the numbers">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-indigo-500/10 via-white/[0.02] to-violet-500/10 px-6 py-12 sm:px-10">
        <Reveal>
          <p className="text-center text-xs font-medium uppercase tracking-[0.22em] text-indigo-200/70">
            Proof in the numbers
          </p>
          <p className="mx-auto mt-3 max-w-xl text-center text-pretty text-lg text-white/55">
            Reliability and speed teams feel on day one.
          </p>
        </Reveal>
        <dl className="mt-10 grid grid-cols-2 gap-8 md:grid-cols-4 md:gap-6">
          {stats.map((stat, index) => (
            <Reveal key={stat.label} delay={index * 0.06}>
              <div className="text-center">
                <dt className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                  <NumberTicker value={stat.value} className="text-white" />
                  <span>{stat.suffix}</span>
                </dt>
                <dd className="mt-2 text-sm text-white/50">{stat.label}</dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
