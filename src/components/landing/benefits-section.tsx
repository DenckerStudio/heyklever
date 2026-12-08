"use client";

import { benefits, integrations } from "@/components/landing/landing-copy";
import { Reveal, SectionHeading } from "@/components/landing/reveal";

export function BenefitsSection() {
  return (
    <section id="benefits" className="scroll-mt-28 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Benefits"
          title="Built for teams that cannot pause operations to modernize."
          align="left"
        />
        <div className="mt-14 flex flex-col gap-16 md:gap-24">
          {benefits.map((benefit, index) => {
            const reverse = index % 2 === 1;
            return (
              <Reveal key={benefit.num}>
                <div className="grid items-start gap-6 md:grid-cols-2 md:gap-16">
                  <div className={reverse ? "md:order-2" : ""}>
                    <p className="font-mono text-sm text-indigo-300/80">{benefit.num}</p>
                    <h3 className="mt-3 whitespace-pre-line text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
                      {benefit.title}
                    </h3>
                  </div>
                  <p className="text-pretty text-base leading-relaxed text-white/60 md:text-lg">
                    {benefit.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-16">
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/40">Integrations</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {integrations.map((name) => (
                <li
                  key={name}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-white/70"
                >
                  {name}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
