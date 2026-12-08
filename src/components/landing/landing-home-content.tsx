"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "motion/react";
import { LandingNav } from "@/components/landing/landing-nav";
import { ScrollHero } from "@/components/landing/scroll-hero";
import { IntegrationsMarquee } from "@/components/landing/integrations-marquee";
import { FeaturesBento } from "@/components/landing/features-bento";
import { StatsBand } from "@/components/landing/stats-band";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { BenefitsSection } from "@/components/landing/benefits-section";
import { TestimonialsMarquee } from "@/components/landing/testimonials-marquee";
import { CtaBanner, PricingSection } from "@/components/landing/pricing-section";
import { FaqSection } from "@/components/landing/faq-section";
import { LandingFooter } from "@/components/landing/landing-footer";

gsap.registerPlugin(ScrollTrigger);

function LandingBackdrop() {
  const rootRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;

  useGSAP(
    () => {
      if (reduce) return;
      const root = rootRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px)", () => {
        const layers = root.querySelectorAll<HTMLElement>("[data-parallax]");
        layers.forEach((layer) => {
          const speed = Number(layer.dataset.parallax ?? "0");
          gsap.to(layer, {
            y: () => speed * window.innerHeight,
            ease: "none",
            scrollTrigger: {
              trigger: document.body,
              start: "top top",
              end: "bottom bottom",
              scrub: true,
              invalidateOnRefresh: true,
            },
          });
        });
      });

      return () => mm.revert();
    },
    { dependencies: [reduce], scope: rootRef },
  );

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <div
        data-parallax="-0.18"
        className="absolute -left-40 top-[-12%] h-[42rem] w-[42rem] rounded-full bg-indigo-600/25 blur-[110px]"
      />
      <div
        data-parallax="0.22"
        className="absolute -right-24 top-[28%] h-[34rem] w-[34rem] rounded-full bg-violet-600/20 blur-[120px]"
      />
      <div
        data-parallax="-0.1"
        className="absolute bottom-[-8%] left-[20%] h-[28rem] w-[28rem] rounded-full bg-fuchsia-600/15 blur-[100px]"
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.18),transparent_55%)]" />
      <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,#000_20%,transparent_85%)]" />
    </div>
  );
}

export function LandingHomeContent() {
  useEffect(() => {
    const previous = document.body.style.backgroundColor;
    document.body.style.backgroundColor = "#050508";
    return () => {
      document.body.style.backgroundColor = previous;
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#050508] text-white">
      <LandingBackdrop />
      <LandingNav />
      <main id="main" className="relative z-10">
        <ScrollHero />
        <IntegrationsMarquee />
        <FeaturesBento />
        <StatsBand />
        <HowItWorksSection />
        <BenefitsSection />
        <TestimonialsMarquee />
        <PricingSection />
        <FaqSection />
        <CtaBanner />
        <LandingFooter />
      </main>
    </div>
  );
}
