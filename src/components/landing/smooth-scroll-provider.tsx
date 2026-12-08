"use client";

import { useEffect, useState } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { LenisContext } from "@/components/landing/lenis-context";

gsap.registerPlugin(ScrollTrigger);

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const [lenis, setLenis] = useState<Lenis | null>(null);

  useEffect(() => {
    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobileMq = window.matchMedia("(max-width: 767px)");
    const scrollEl = document.documentElement;
    let instance: Lenis | null = null;
    let rafId = 0;
    let alive = true;

    const refresh = () => ScrollTrigger.refresh();

    const stop = () => {
      cancelAnimationFrame(rafId);
      if (!instance) return;
      instance.destroy();
      instance = null;
      ScrollTrigger.scrollerProxy(scrollEl, {});
      setLenis(null);
    };

    const start = () => {
      stop();
      alive = true;
      if (reduceMq.matches || mobileMq.matches) {
        requestAnimationFrame(refresh);
        return;
      }

      instance = new Lenis({
        duration: 1.15,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        touchMultiplier: 1,
      });
      setLenis(instance);

      ScrollTrigger.scrollerProxy(scrollEl, {
        scrollTop(value?: number) {
          if (value !== undefined) {
            instance?.scrollTo(value, { immediate: true });
          }
          return instance?.scroll ?? 0;
        },
        getBoundingClientRect() {
          return {
            top: 0,
            left: 0,
            width: window.innerWidth,
            height: window.innerHeight,
          };
        },
      });

      instance.on("scroll", () => ScrollTrigger.update());

      const raf = (time: number) => {
        if (!alive || !instance) return;
        instance.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
      requestAnimationFrame(refresh);
    };

    start();
    reduceMq.addEventListener("change", start);
    mobileMq.addEventListener("change", start);
    window.addEventListener("resize", refresh);

    return () => {
      alive = false;
      reduceMq.removeEventListener("change", start);
      mobileMq.removeEventListener("change", start);
      window.removeEventListener("resize", refresh);
      stop();
    };
  }, []);

  return <LenisContext.Provider value={lenis}>{children}</LenisContext.Provider>;
}
