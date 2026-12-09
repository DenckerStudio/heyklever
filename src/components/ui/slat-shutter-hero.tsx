"use client";

import * as React from "react";
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useMotionValueEvent,
  useReducedMotion,
  cubicBezier,
  AnimatePresence,
  type MotionValue,
} from "motion/react";
import { cn } from "@/lib/utils";
import { HeroCoverSlice, HeroVideoCover, useLiveHeroCover } from "@/components/ui/hero-video-cover";

const ease = cubicBezier(0.42, 0, 0, 1);

export interface SlatShutterHeroProps {
  /** Image shown first, cut into vertical slats. Omit when `cover` is `video`. */
  coverSrc?: string;
  /** Looping video drawn into the slats. */
  coverVideoSrc?: string;
  /** Still frame shown before the video paints, and in the slat fallback. */
  coverPosterSrc?: string;
  /** Live cover drawn into the slats. */
  cover?: "image" | "video";
  /** Image revealed behind the slats when no reveal content is passed */
  revealSrc?: string;
  /** Custom scene revealed behind the slats */
  revealContent?: React.ReactNode;
  /** Two-line headline shown over the cover image */
  coverTitle: [string, string];
  /** Two-line headline shown once the slats have opened */
  revealTitle: [string, string];
  /** Small line above the headline */
  kicker?: string;
  /** Caption shown once the slats open */
  caption?: string;
  /** Clickable actions under the headline */
  actions?: React.ReactNode;
  /** Number of slats (4 to 12 works best) */
  slats?: number;
  /** Scroll length of the section, in viewport heights */
  length?: number;
  className?: string;
}

function Slat({
  index,
  count,
  progress,
  src,
  video,
  posterSrc,
}: {
  index: number;
  count: number;
  progress: MotionValue<number>;
  src?: string;
  video?: boolean;
  posterSrc?: string;
}) {
  const mid = (count - 1) / 2;
  const order = Math.abs(index - mid) / Math.max(mid, 1);
  const start = 0.12 + order * 0.16;
  const end = start + 0.42;
  const dir = index % 2 === 0 ? -1 : 1;
  const y = useTransform(progress, [start, end], ["0%", `${dir * 104}%`], { ease });

  return (
    <motion.div
      aria-hidden
      className="relative h-full overflow-hidden will-change-transform"
      style={{ y, width: `calc(${100 / count}% + 1px)`, marginRight: "-1px" }}
    >
      {video ? (
        <HeroCoverSlice index={index} count={count} posterSrc={posterSrc} />
      ) : (
        <div
          className="absolute inset-y-0 bg-cover bg-center"
          style={{
            backgroundImage: src ? `url("${src}")` : undefined,
            width: `${count * 100}%`,
            left: `${-index * 100}%`,
          }}
        />
      )}
    </motion.div>
  );
}

function Headline({ lines }: { lines: [string, string] }) {
  return (
    <motion.h1
      className="text-[clamp(2.25rem,5.4vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.04em] text-white"
      initial="hidden"
      animate="show"
      exit="exit"
    >
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-[0.08em]">
          <motion.span
            className="block"
            variants={{
              hidden: { y: "110%" },
              show: {
                y: "0%",
                transition: { duration: 0.9, ease: [0.42, 0, 0, 1], delay: 0.08 * i },
              },
              exit: {
                y: "-110%",
                transition: { duration: 0.45, ease: [0.42, 0, 1, 1], delay: 0.05 * i },
              },
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </motion.h1>
  );
}

function HeroCopy({
  kicker,
  title,
  caption,
  actions,
  revealed,
}: {
  kicker?: string;
  title: [string, string];
  caption?: string;
  actions?: React.ReactNode;
  revealed?: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-6 md:px-12 md:pb-12">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          {kicker ? (
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-indigo-200/80">
              {kicker}
            </p>
          ) : null}
          <AnimatePresence mode="wait" initial={false}>
            <Headline key={title.join("|")} lines={title} />
          </AnimatePresence>
          {actions ? <div className="pointer-events-auto mt-6 flex flex-wrap gap-3">{actions}</div> : null}
        </div>
        {caption && revealed ? (
          <p className="pointer-events-none max-w-sm text-pretty text-sm leading-relaxed text-white/75 lg:text-right lg:text-[15px]">
            {caption}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function SlatShutterHero({
  coverSrc,
  coverVideoSrc,
  coverPosterSrc,
  cover = "image",
  revealSrc,
  revealContent,
  coverTitle,
  revealTitle,
  kicker,
  caption,
  actions,
  slats = 8,
  length = 2.6,
  className,
}: SlatShutterHeroProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const liveVideo = useLiveHeroCover();
  const video = cover === "video";
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.4 });
  const [revealed, setRevealed] = React.useState(false);

  useMotionValueEvent(scrollYProgress, "change", (v) => setRevealed(v > 0.42));

  const revealScale = useTransform(progress, [0.1, 0.85], [1.08, 1], { ease });
  const shade = useTransform(progress, [0, 0.5], video ? [0.35, 0.12] : [0.55, 0.18]);

  const scene = revealContent ?? (
    <div
      aria-hidden
      className="h-full w-full bg-cover bg-center"
      style={revealSrc ? { backgroundImage: `url("${revealSrc}")` } : undefined}
    />
  );

  if (reduce) {
    return (
      <section className={cn("relative h-svh w-full overflow-hidden bg-[#050508]", className)}>
        <div className="absolute inset-0">{scene}</div>
        <div className="absolute inset-0 bg-black/35" />
        <HeroCopy kicker={kicker} title={revealTitle} caption={caption} actions={actions} revealed />
      </section>
    );
  }

  return (
    <section
      ref={ref}
      className={cn("relative w-full bg-[#050508]", className)}
      style={{ height: `${length * 100}svh` }}
    >
      <div className="sticky top-0 h-svh w-full overflow-hidden">
        <motion.div className="absolute inset-0" style={{ scale: revealScale }}>
          {scene}
        </motion.div>

        <HeroVideoCover
          src={coverVideoSrc ?? ""}
          poster={coverPosterSrc ?? ""}
          progress={progress}
          active={video && liveVideo && Boolean(coverVideoSrc)}
        >
          <div className="absolute inset-0 flex">
            {Array.from({ length: slats }).map((_, i) => (
              <Slat
                key={i}
                index={i}
                count={slats}
                progress={progress}
                src={coverSrc}
                video={video}
                posterSrc={coverPosterSrc}
              />
            ))}
          </div>
        </HeroVideoCover>

        <motion.div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#050508] via-[#050508]/70 to-transparent" />

        <HeroCopy
          kicker={kicker}
          title={revealed ? revealTitle : coverTitle}
          caption={caption}
          actions={actions}
          revealed={revealed}
        />
      </div>
    </section>
  );
}
