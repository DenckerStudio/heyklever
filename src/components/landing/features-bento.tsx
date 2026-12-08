"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { features, integrations } from "@/components/landing/landing-copy";
import { Reveal, SectionHeading } from "@/components/landing/reveal";

function WorkflowStack() {
  const steps = ["Ingest", "Index", "Answer", "Generate"];
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setActive((value) => (value + 1) % steps.length), 1400);
    return () => window.clearInterval(id);
  }, [reduce, steps.length]);

  return (
    <div className="flex flex-col gap-2">
      {steps.map((step, index) => {
        const on = index === active;
        return (
          <div
            key={step}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm transition ${
              on
                ? "border-indigo-300/50 bg-indigo-400/15 text-white"
                : "border-white/10 bg-white/[0.03] text-white/55"
            }`}
          >
            <span>{step}</span>
            <span className={`h-2 w-2 rounded-full ${on ? "bg-indigo-300" : "bg-white/20"}`} />
          </div>
        );
      })}
    </div>
  );
}

function FloatingSources() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-wrap gap-2">
      {integrations.slice(0, 6).map((name, index) => (
        <motion.span
          key={name}
          className="rounded-full border border-white/10 bg-[#12121b] px-3 py-1.5 text-xs text-white/75"
          animate={reduce ? undefined : { y: [0, index % 2 === 0 ? -6 : 6, 0] }}
          transition={{
            duration: 4 + index * 0.25,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          {name}
        </motion.span>
      ))}
    </div>
  );
}

function SearchPreview() {
  const queries = ["onboarding SLA", "Q3 client brief", "security addendum"];
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setIndex((value) => (value + 1) % queries.length), 2200);
    return () => window.clearInterval(id);
  }, [reduce, queries.length]);

  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-4 font-mono text-xs text-indigo-100/80">
      <p className="text-white/35">search --sources all</p>
      <p className="mt-2 text-sm text-white">
        {queries[index]}
        <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-indigo-300 align-middle motion-reduce:hidden" />
      </p>
      <p className="mt-3 text-emerald-300/80">3 grounded passages</p>
    </div>
  );
}

const visuals = [WorkflowStack, FloatingSources, SearchPreview] as const;

export function FeaturesBento() {
  return (
    <section id="features" className="scroll-mt-28 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Platform capabilities"
          title="Everything your knowledge needs. Nothing it doesn't."
          description="Purpose-built for teams who already have the documents. Klever AI connects them, searches them, and turns them into decisions."
        />
        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
          {features.map((feature, index) => {
            const span =
              index === 0 ? "md:col-span-7" : index === 1 ? "md:col-span-5" : "md:col-span-4";
            const Visual = index < visuals.length ? visuals[index] : null;
            return (
              <Reveal key={feature.num} delay={index * 0.05} className={span}>
                <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition duration-300 hover:-translate-y-1 hover:border-indigo-300/40 hover:shadow-[0_20px_60px_rgba(99,102,241,0.12)]">
                  {Visual ? (
                    <div className="border-b border-white/10 bg-white/[0.02] p-5 sm:p-6">
                      <Visual />
                    </div>
                  ) : null}
                  <div className="flex flex-1 flex-col gap-2 p-5 sm:p-6">
                    <p className="font-mono text-[11px] text-indigo-300/70">{feature.num}</p>
                    <h3 className="text-lg font-semibold tracking-tight text-white">{feature.title}</h3>
                    <p className="text-sm leading-relaxed text-white/55">{feature.text}</p>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
