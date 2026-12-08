"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { PLATFORM_PLANS, SETUP_FEE, type PlanSlug } from "@/lib/pricing-constants";
import { sharedPlanFeatures } from "@/components/landing/landing-copy";
import { Reveal, SectionHeading } from "@/components/landing/reveal";

const PLAN_ORDER: PlanSlug[] = ["starter", "growth", "pro"];

function formatTokens(n: number) {
  if (n >= 1_000_000) {
    const millions = n / 1_000_000;
    return Number.isInteger(millions) ? `${millions}M` : `${millions.toFixed(1)}M`;
  }
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-28 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Pricing"
          title="Plans that match how your team works"
          description="Every tier includes the same core platform: RAG chat, document intelligence, client pages, and analytics. Scale tokens, storage, and published client experiences as you grow."
        />

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {PLAN_ORDER.map((slug, index) => {
            const plan = PLATFORM_PLANS[slug];
            const popular = slug === "growth";
            return (
              <Reveal key={slug} delay={index * 0.06}>
                <article
                  className={`relative flex h-full flex-col rounded-3xl border p-6 sm:p-7 ${
                    popular
                      ? "border-indigo-300/40 bg-gradient-to-b from-indigo-500/15 to-transparent shadow-[inset_0_0_0_1px_rgba(129,140,248,0.18)] lg:-translate-y-2"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  {popular ? (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-indigo-500 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
                      Popular
                    </span>
                  ) : null}
                  <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                  <p className="mt-3 flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-tight text-white">${plan.price}</span>
                    <span className="text-sm text-white/45">/month</span>
                  </p>
                  <p className="mt-2 text-sm text-white/50">
                    {formatTokens(plan.includedTokens)} included AI tokens per billing period
                  </p>
                  <ul className="mt-6 space-y-3 text-sm text-white/75">
                    <li className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden />
                      <span>{plan.specs.storage} team storage</span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden />
                      <span>
                        {plan.specs.clientPages} client page{plan.specs.clientPages === 1 ? "" : "s"} (public AI
                        chat for your brand)
                      </span>
                    </li>
                    <li className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" aria-hidden />
                      <span>{plan.specs.documents} documents</span>
                    </li>
                  </ul>
                  <div className="my-6 h-px bg-white/10" />
                  <p className="text-xs font-medium uppercase tracking-wider text-white/35">Also included</p>
                  <ul className="mt-3 space-y-2.5 text-sm text-white/55">
                    {sharedPlanFeatures.map((feature) => (
                      <li key={feature} className="flex gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300/80" aria-hidden />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-8">
                    <Link
                      href="/signup"
                      className={`inline-flex min-h-12 w-full items-center justify-center rounded-full text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
                        popular
                          ? "bg-white text-black hover:bg-white/90 focus-visible:outline-white"
                          : "border border-white/20 bg-white/[0.04] text-white hover:border-indigo-300/40 hover:bg-white/[0.08] focus-visible:outline-indigo-300"
                      }`}
                    >
                      Get started
                    </Link>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-relaxed text-white/45">
          <span className="text-white/70">14-day trial</span> on paid plans when you subscribe from your
          workspace. One-time <span className="text-white/70">${SETUP_FEE.price}</span>{" "}
          {SETUP_FEE.name.toLowerCase()} applies at checkout. Need a custom deployment or higher limits?{" "}
          <Link href="/docs" className="text-indigo-300 underline-offset-2 hover:underline">
            Read the docs
          </Link>{" "}
          or talk to us from the dashboard after you sign up.
        </p>
      </div>
    </section>
  );
}

export function CtaBanner() {
  return (
    <section className="px-4 py-16 sm:px-6 sm:py-24" aria-labelledby="landing-cta-title">
      <Reveal>
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-indigo-500/20 via-[#0c0c14] to-violet-500/20 px-6 py-14 text-center sm:px-12 sm:py-20">
          <div
            className="pointer-events-none absolute -left-16 top-0 h-48 w-48 rounded-full bg-indigo-400/20 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-fuchsia-400/20 blur-3xl"
            aria-hidden
          />
          <h2
            id="landing-cta-title"
            className="relative text-balance text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl"
          >
            The future of team intelligence starts today.
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-pretty text-base text-white/60">
            Join the teams already using Klever AI to transform how they work with knowledge.
          </p>
          <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-white px-8 text-sm font-semibold text-black transition hover:bg-white/90 sm:w-auto"
            >
              Take charge of your team
            </Link>
            <Link
              href="#pricing"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/20 px-8 text-sm font-medium text-white/85 transition hover:border-white/40 hover:text-white sm:w-auto"
            >
              View pricing
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
