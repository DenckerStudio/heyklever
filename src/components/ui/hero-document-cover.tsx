"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import {
  CanvasTexture,
  DoubleSide,
  type Group,
  type Mesh,
  SRGBColorSpace,
} from "three";

const SLICE_COUNT_ATTR = "data-cover-index";
const SLICE_TOTAL_ATTR = "data-cover-count";

type SliceApi = {
  register: (node: HTMLCanvasElement) => void;
  unregister: (node: HTMLCanvasElement) => void;
};

const SliceApiContext = createContext<SliceApi | null>(null);

function makeDocumentTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#f4f5fb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#4f46e5";
  ctx.fillRect(0, 0, canvas.width, 18);
  ctx.fillStyle = "#1e1b4b";
  ctx.globalAlpha = 0.88;
  ctx.fillRect(44, 64, 250, 22);
  ctx.globalAlpha = 0.22;
  for (let line = 0; line < 11; line += 1) {
    const width = line % 4 === 3 ? 250 : 410;
    ctx.fillRect(44, 124 + line * 42, width, 10);
  }
  ctx.globalAlpha = 0.14;
  ctx.fillRect(44, 600, 160, 28);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function DocumentCard({
  index,
  count,
  map,
  open,
}: {
  index: number;
  count: number;
  map: CanvasTexture;
  open: RefObject<number>;
}) {
  const ref = useRef<Mesh>(null);

  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const spread = open.current ?? 0;
    const offset = index - (count - 1) / 2;
    mesh.position.set(
      offset * (0.28 + spread * 0.92),
      Math.abs(offset) * -0.04,
      -0.2 - Math.abs(offset) * (0.12 + spread * 0.28),
    );
    mesh.rotation.set(0, offset * (0.1 + spread * 0.26), offset * -0.015);
  });

  return (
    <mesh ref={ref}>
      <planeGeometry args={[1.22, 1.58]} />
      <meshStandardMaterial
        map={map}
        roughness={0.58}
        metalness={0.04}
        side={DoubleSide}
      />
    </mesh>
  );
}

function CrystalCore({
  open,
}: {
  open: RefObject<number>;
}) {
  const pivot = useRef<Group>(null);
  const inner = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    const pivotNode = pivot.current;
    if (!pivotNode) return;
    const amount = open.current ?? 0;
    pivotNode.rotation.y = clock.elapsedTime * (0.38 + amount * 0.35);
    pivotNode.rotation.z = 0.28 + amount * 0.42;
    pivotNode.rotation.x = 0.12 + Math.sin(clock.elapsedTime * 0.55) * 0.08;
    pivotNode.position.z = 0.46 + amount * 0.06;
    const innerMat = inner.current?.material;
    if (innerMat && "emissiveIntensity" in innerMat && typeof innerMat.emissiveIntensity === "number") {
      innerMat.emissiveIntensity = 0.85 + amount * 1.35;
    }
  });

  return (
    <group ref={pivot} position={[0, 0, 0]}>
      <mesh scale={1.12}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshBasicMaterial color="#818cf8" transparent opacity={0.1} depthWrite={false} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshPhysicalMaterial
          color="#c7d2fe"
          emissive="#6366f1"
          emissiveIntensity={0.65}
          metalness={0.05}
          roughness={0.04}
          transmission={0.72}
          thickness={0.85}
          ior={1.45}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={inner}>
        <icosahedronGeometry args={[0.2, 0]} />
        <meshPhysicalMaterial
          color="#eef2ff"
          emissive="#818cf8"
          emissiveIntensity={1.35}
          metalness={0.12}
          roughness={0.06}
          transmission={0.35}
          thickness={0.4}
          ior={1.52}
        />
      </mesh>
    </group>
  );
}

function KnowledgeCore({
  progress,
  slices,
}: {
  progress: MotionValue<number>;
  slices: RefObject<Set<HTMLCanvasElement>>;
}) {
  const group = useRef<Group>(null);
  const open = useRef(0);
  const { camera } = useThree();
  const map = useMemo(() => makeDocumentTexture(), []);

  useEffect(() => {
    return () => {
      map?.dispose();
    };
  }, [map]);

  useFrame(({ clock }) => {
    const amount = Math.min(Math.max(progress.get(), 0) / 0.45, 1);
    open.current = amount;
    const root = group.current;
    if (!root) return;
    root.rotation.y = clock.elapsedTime * 0.22 + amount * 1.05;
    root.rotation.x = -0.2 + Math.sin(clock.elapsedTime * 0.35) * 0.035;
    root.position.y = 0.48 + Math.sin(clock.elapsedTime * 0.65) * 0.05;
    camera.position.z = 6.55 - amount * 0.85;
  });

  useFrame(({ gl, scene, camera: activeCamera }) => {
    gl.render(scene, activeCamera);
    const source = gl.domElement;
    if (source.width < 2 || source.height < 2) return;
    for (const dest of slices.current ?? []) {
      const index = Number(dest.getAttribute(SLICE_COUNT_ATTR));
      const count = Number(dest.getAttribute(SLICE_TOTAL_ATTR));
      if (!count || Number.isNaN(index) || dest.width < 1 || dest.height < 1) continue;
      const ctx = dest.getContext("2d");
      if (!ctx) continue;
      const sw = source.width / count;
      ctx.drawImage(source, index * sw, 0, sw, source.height, 0, 0, dest.width, dest.height);
    }
  }, 1);

  if (!map) return null;

  return (
    <group ref={group}>
      <CrystalCore open={open} />
      {Array.from({ length: 5 }, (_, index) => (
        <DocumentCard key={index} index={index} count={5} map={map} open={open} />
      ))}
    </group>
  );
}

function SourceCanvas({
  progress,
  slices,
}: {
  progress: MotionValue<number>;
  slices: RefObject<Set<HTMLCanvasElement>>;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      setRunning(entry?.isIntersecting ?? false);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame} aria-hidden className="pointer-events-none absolute inset-0 opacity-0">
      <Canvas
        className="h-full w-full"
        camera={{ position: [0, 0.15, 6.55], fov: 34 }}
        dpr={[1, 1.25]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        frameloop={running ? "always" : "never"}
      >
        <color attach="background" args={["#07060f"]} />
        <fog attach="fog" args={["#07060f", 8, 16]} />
        <ambientLight intensity={0.45} />
        <directionalLight position={[3.2, 4.2, 5]} intensity={1.6} color="#eef2ff" />
        <pointLight position={[-3.2, 1.2, 2.4]} intensity={12} color="#818cf8" distance={14} />
        <pointLight position={[3.4, -0.8, 1.6]} intensity={8} color="#c084fc" distance={12} />
        <KnowledgeCore progress={progress} slices={slices} />
      </Canvas>
    </div>
  );
}

export function HeroDocumentCover({
  progress,
  active,
  children,
}: {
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
      {active ? <SourceCanvas progress={progress} slices={slices} /> : null}
      {children}
    </SliceApiContext.Provider>
  );
}

export function HeroCoverSlice({ index, count }: { index: number; count: number }) {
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_34%,rgba(129,140,248,0.38),transparent_58%),linear-gradient(#12111c,#07060f)]" />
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
