"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { useMotionValueEvent, type MotionValue } from "motion/react";

export const HERO_FLOW_VIDEO = "/landing/hero-flow.mp4";
export const HERO_FLOW_POSTER = "/landing/hero-flow-poster.webp";

const SLICE_COUNT_ATTR = "data-cover-index";
const SLICE_TOTAL_ATTR = "data-cover-count";

type SliceApi = {
  register: (node: HTMLCanvasElement) => void;
  unregister: (node: HTMLCanvasElement) => void;
};

const SliceApiContext = createContext<SliceApi | null>(null);

function paintSlices(video: HTMLVideoElement, slices: Set<HTMLCanvasElement>) {
  const vW = video.videoWidth;
  const vH = video.videoHeight;
  if (vW < 2 || vH < 2 || video.readyState < 2) return;

  for (const dest of slices) {
    const index = Number(dest.getAttribute(SLICE_COUNT_ATTR));
    const count = Number(dest.getAttribute(SLICE_TOTAL_ATTR));
    if (!count || Number.isNaN(index) || dest.width < 1 || dest.height < 1) continue;
    const ctx = dest.getContext("2d");
    if (!ctx) continue;

    const viewW = dest.width * count;
    const viewH = dest.height;
    const scale = Math.max(viewW / vW, viewH / vH);
    const scaledW = vW * scale;
    const scaledH = vH * scale;
    const cropX = (scaledW - viewW) / 2;
    const cropY = (scaledH - viewH) / 2;
    const sx = (cropX + index * dest.width) / scale;
    const sy = cropY / scale;
    const sw = dest.width / scale;
    const sh = dest.height / scale;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dest.width, dest.height);
  }
}

function SourceVideo({
  src,
  poster,
  progress,
  slices,
}: {
  src: string;
  poster: string;
  progress: MotionValue<number>;
  slices: MutableRefObject<Set<HTMLCanvasElement>>;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inView = useRef(true);

  const syncPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const opened = progress.get() > 0.55;
    const visibleTab = document.visibilityState === "visible";
    if (inView.current && visibleTab && !opened) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [progress]);

  useEffect(() => {
    const node = frame.current;
    const video = videoRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      inView.current = entry?.isIntersecting ?? false;
      syncPlayback();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      video?.pause();
    };
  }, [syncPlayback]);

  useMotionValueEvent(progress, "change", () => {
    syncPlayback();
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let frameId = 0;
    const tick = () => {
      paintSlices(video, slices.current);
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [slices]);

  return (
    <div ref={frame} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden opacity-0">
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
      />
    </div>
  );
}

export function HeroVideoCover({
  src,
  poster,
  progress,
  active,
  children,
}: {
  src: string;
  poster: string;
  progress: MotionValue<number>;
  active: boolean;
  children: ReactNode;
}) {
  const slices = useRef<Set<HTMLCanvasElement>>(new Set());
  const api = useMemo<SliceApi>(
    () => ({
      register: (node) => {
        slices.current.add(node);
      },
      unregister: (node) => {
        slices.current.delete(node);
      },
    }),
    [],
  );

  return (
    <SliceApiContext.Provider value={api}>
      {active ? (
        <SourceVideo src={src} poster={poster} progress={progress} slices={slices} />
      ) : null}
      {children}
    </SliceApiContext.Provider>
  );
}

export function HeroCoverSlice({
  index,
  count,
  posterSrc,
}: {
  index: number;
  count: number;
  posterSrc?: string;
}) {
  const api = useContext(SliceApiContext);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !api) return;
    node.setAttribute(SLICE_COUNT_ATTR, String(index));
    node.setAttribute(SLICE_TOTAL_ATTR, String(count));
    api.register(node);

    const resize = () => {
      const rect = node.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (node.width !== width) node.width = width;
      if (node.height !== height) node.height = height;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => {
      observer.disconnect();
      api.unregister(node);
    };
  }, [api, count, index]);

  return (
    <>
      <div
        className="absolute inset-y-0 bg-cover bg-center"
        style={{
          backgroundImage: posterSrc ? `url("${posterSrc}")` : undefined,
          backgroundColor: "#07060f",
          width: `${count * 100}%`,
          left: `${-index * 100}%`,
        }}
      />
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
    </>
  );
}

export function useLiveHeroCover() {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const sync = () => setLive(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return live;
}
