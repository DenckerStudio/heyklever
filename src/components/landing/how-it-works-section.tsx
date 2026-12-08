"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "motion/react";
import { steps } from "@/components/landing/landing-copy";
import { SectionHeading } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger);

function StepCard({
  step,
  className,
}: {
  step: (typeof steps)[number];
  className?: string;
}) {
  return (
    <article
      className={cn(
        "flex min-h-[260px] shrink-0 flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-8",
        className,
      )}
    >
      <p className="font-mono text-sm text-indigo-300/80">{step.num}</p>
      <div>
        <h3 className="text-2xl font-semibold tracking-tight text-white">{step.title}</h3>
        <p className="mt-3 text-sm leading-relaxed text-white/60">{step.description}</p>
      </div>
    </article>
  );
}

function VerticalSteps() {
  return (
    <div className="mx-auto mt-10 flex max-w-xl flex-col gap-4">
      {steps.map((step) => (
        <StepCard key={step.num} step={step} className="w-full" />
      ))}
    </div>
  );
}

export function HowItWorksSection() {
  const pinRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;

  useGSAP(
    () => {
      if (reduce) return;
      const pin = pinRef.current;
      const track = trackRef.current;
      if (!pin || !track) return;

      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px)", () => {
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 64);
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: pin,
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.65,
            invalidateOnRefresh: true,
            anticipatePin: 1,
          },
        });
      });

      return () => mm.revert();
    },
    { dependencies: [reduce] },
  );

  return (
    <section id="how-it-works" className="scroll-mt-28 py-20 sm:py-28">
      <div className="px-4 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            eyebrow="How it works"
            title="From connected files to answers you can act on."
            description="Four steps. The same path on every plan."
          />
        </div>
      </div>

      <div className="px-4 sm:px-6 md:hidden">
        <VerticalSteps />
      </div>

      {reduce ? (
        <div className="hidden px-6 md:block">
          <div className="mx-auto mt-12 grid max-w-6xl grid-cols-2 gap-4 xl:grid-cols-4">
            {steps.map((step) => (
              <StepCard key={step.num} step={step} className="w-full" />
            ))}
          </div>
        </div>
      ) : (
        <div ref={pinRef} className="relative mt-8 hidden h-svh overflow-hidden md:block">
          <div ref={trackRef} className="flex h-full items-center gap-5 pl-[max(1.5rem,8vw)] pr-16">
            {steps.map((step) => (
              <StepCard key={step.num} step={step} className="w-[min(78vw,26rem)]" />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
