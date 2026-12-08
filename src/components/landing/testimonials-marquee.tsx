"use client";

import { Marquee } from "@/components/ui/marquee";
import { testimonials } from "@/components/landing/landing-copy";
import { SectionHeading } from "@/components/landing/reveal";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function QuoteCard({
  quote,
  author,
  role,
  company,
}: (typeof testimonials)[number]) {
  return (
    <figure className="w-[min(82vw,22rem)] shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-left">
      <blockquote className="text-sm leading-relaxed text-white/80">“{quote}”</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-indigo-400/15 text-xs font-semibold text-indigo-100">
          {initials(author)}
        </span>
        <span>
          <span className="block text-sm font-medium text-white">{author}</span>
          <span className="block text-xs text-white/45">
            {role}, {company}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}

export function TestimonialsMarquee() {
  const secondRow = [...testimonials].reverse();

  return (
    <section id="testimonials" className="scroll-mt-28 overflow-hidden py-20 sm:py-28">
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          .landing-marquee * { animation: none !important; }
        }
      `}</style>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Testimonials"
          title="Trusted by teams who live in their documents."
        />
      </div>
      <div className="landing-marquee relative mt-12">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#050508] to-transparent sm:w-24" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#050508] to-transparent sm:w-24" />
        <Marquee pauseOnHover className="[--duration:46s] [--gap:1rem]">
          {testimonials.map((item) => (
            <QuoteCard key={item.author} {...item} />
          ))}
        </Marquee>
        <Marquee reverse pauseOnHover className="mt-4 [--duration:54s] [--gap:1rem]">
          {secondRow.map((item) => (
            <QuoteCard key={`${item.author}-rev`} {...item} />
          ))}
        </Marquee>
      </div>
    </section>
  );
}
