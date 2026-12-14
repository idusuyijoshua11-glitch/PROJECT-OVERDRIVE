import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, OrbitControls, Ring, useGLTF, useProgress } from "@react-three/drei";
import { motion } from "framer-motion";
import * as THREE from "three";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cpu,
  Flame,
  Gauge,
  Gem,
  Lock,
  Paintbrush,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
// One car list shared with the LAN race (same models, same paint materials).
// This file lives in src/components/, lan-multiplayer is in src/.
import { CAR_MODEL_BASE, CARS, carSpec } from "../lan-multiplayer/lanCars";
import ModelErrorBoundary from "../lan-multiplayer/ModelErrorBoundary";

/* ---------- types & garage data ---------- */
type CameraView = "OVERVIEW" | "FRONT" | "WHEELS" | "REAR";

type GarageCar = {
  id: string;
  name: string;
  tier: "APEX" | "ELITE" | "PRO";
  modelUrl: string;
  owned: boolean;
  price?: number;
  maxKmh: number;
  baseStats: { speed: number; accel: number; nitro: number; handling: number };
};

export type PaintOption = { id: string; name: string; hex: string; accent: string };
type UpgradeKey = "engine" | "turbo" | "nitro" | "tires";

/** Garage economy per car (models + paint come from lanCars.ts). */
const ECONOMY: Record<string, Omit<GarageCar, "id" | "name" | "modelUrl">> = {
  hypercar: { tier: "APEX", owned: true, maxKmh: 412, baseStats: { speed: 90, accel: 84, nitro: 92, handling: 86 } },
  "track-day-coupe": { tier: "PRO", owned: true, maxKmh: 338, baseStats: { speed: 78, accel: 80, nitro: 76, handling: 92 } },
  "pocket-rocket-hatch": { tier: "PRO", owned: true, maxKmh: 248, baseStats: { speed: 62, accel: 72, nitro: 70, handling: 90 } },
  "executive-sedan": { tier: "PRO", owned: true, maxKmh: 270, baseStats: { speed: 66, accel: 62, nitro: 64, handling: 70 } },
  danfo: { tier: "PRO", owned: true, maxKmh: 140, baseStats: { speed: 30, accel: 32, nitro: 40, handling: 35 } },
  keke: { tier: "PRO", owned: true, maxKmh: 95, baseStats: { speed: 20, accel: 45, nitro: 50, handling: 48 } },
  "electric-sports-saloon": { tier: "ELITE", owned: false, price: 60000, maxKmh: 322, baseStats: { speed: 76, accel: 94, nitro: 80, handling: 78 } },
  "targa-sports-car": { tier: "ELITE", owned: false, price: 75000, maxKmh: 330, baseStats: { speed: 80, accel: 78, nitro: 78, handling: 86 } },
  "classic-v8-fastback": { tier: "ELITE", owned: false, price: 82000, maxKmh: 318, baseStats: { speed: 78, accel: 84, nitro: 82, handling: 66 } },
  "widebody-drift-coupe": { tier: "ELITE", owned: false, price: 90000, maxKmh: 315, baseStats: { speed: 74, accel: 82, nitro: 85, handling: 70 } },
  "super-saloon": { tier: "ELITE", owned: false, price: 110000, maxKmh: 340, baseStats: { speed: 82, accel: 86, nitro: 80, handling: 78 } },
  "mid-engine-sports-coupe": { tier: "APEX", owned: false, price: 160000, maxKmh: 365, baseStats: { speed: 86, accel: 85, nitro: 86, handling: 94 } },
  "drag-coupe": { tier: "APEX", owned: false, price: 185000, maxKmh: 390, baseStats: { speed: 88, accel: 98, nitro: 95, handling: 58 } },
  "v12-grand-coupe": { tier: "APEX", owned: false, price: 220000, maxKmh: 395, baseStats: { speed: 92, accel: 82, nitro: 88, handling: 80 } },
};

const GARAGE_CARS: GarageCar[] = CARS.filter((c) => c.file && ECONOMY[c.id])
  .map((c) => ({ id: c.id, name: c.name.toUpperCase(), modelUrl: CAR_MODEL_BASE + c.file, ...ECONOMY[c.id] }))
  .sort((a, b) => Number(b.owned) - Number(a.owned) || (a.price ?? 0) - (b.price ?? 0));

/** Old ids from the first version of this garage. */
const LEGACY_IDS: Record<string, string> = { c1: "hypercar", c2: "track-day-coupe", c3: "v12-grand-coupe" };
const resolveId = (id?: string) => (id && LEGACY_IDS[id]) || id || "hypercar";

/** The LAN room picks this car up as your default ride. */
const rememberForLan = (id: string) => {
  try {
    localStorage.setItem("overdrive.lan.car", id);
  } catch {
    /* storage unavailable */
  }
};

export const PAINTS: PaintOption[] = [
  { id: "factory", name: "Factory Finish", hex: "#9ca3af", accent: "#fbbf24" },
  { id: "p1", name: "Obsidian Stealth", hex: "#111115", accent: "#fbbf24" },
  { id: "p2", name: "Crimson Syndicate", hex: "#991b1b", accent: "#ff2d3d" },
  { id: "p3", name: "24K Solar Gold", hex: "#b45309", accent: "#fbbf24" },
  { id: "p4", name: "Arctic Titanium", hex: "#cbd5e1", accent: "#38bdf8" },
  { id: "p5", name: "Midnight Emerald", hex: "#064e3b", accent: "#34d399" },
];

const UPGRADES: { key: UpgradeKey; label: string; statBoost: keyof GarageCar["baseStats"]; cost: number }[] = [
  { key: "engine", label: "V12 ECU TUNE", statBoost: "speed", cost: 14500 },
  { key: "turbo", label: "TWIN-SCROLL TURBO", statBoost: "accel", cost: 12000 },
  { key: "nitro", label: "HYPER-NITRO CORE", statBoost: "nitro", cost: 10500 },
  { key: "tires", label: "CARBON SLICKS", statBoost: "handling", cost: 9000 },
];

const CAMERA_PRESETS: Record<CameraView, [number, number, number]> = {
  OVERVIEW: [4.5, 1.5, 5.4],
  FRONT: [3.4, 1.0, 2.6],
  WHEELS: [2.8, 0.55, 2.2],
  REAR: [-4.2, 1.35, -3.2],
};

const cut = (n = 12) =>
  `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

/* ---------- 3D garage stage ---------- */
function StageLoader() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-2 whitespace-nowrap bg-black/90 px-5 py-2.5 ring-1 ring-amber-400/40">
        <span className="text-[11px] font-black tracking-[0.2em] text-amber-400">LOADING CHASSIS</span>
        <div className="h-1 w-28 bg-white/10">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </Html>
  );
}

function CameraRig({ view }: { view: CameraView }) {
  const { camera } = useThree();
  const gliding = useRef(0);
  const target = useMemo(() => new THREE.Vector3(...CAMERA_PRESETS[view]), [view]);

  useEffect(() => {
    gliding.current = 0.9; // seconds of glide; after that OrbitControls is free again
  }, [view]);

  useFrame((_, delta) => {
    if (gliding.current <= 0) return;
    gliding.current -= delta;
    camera.position.lerp(target, 1 - Math.exp(-delta * 6));
    camera.lookAt(0, -0.1, 0);
  });

  return null;
}

const FLOOR_Y = -0.55;

function Car({ carId, url, paint }: { carId: string; url: string; paint: PaintOption }) {
  const { scene } = useGLTF(url);
  const spec = carSpec(carId);

  // Own copy of the model + its paint materials, so tinting never leaks
  // into the LAN race or other screens that load the same file.
  const { object, paintMats } = useMemo(() => {
    const object = scene.clone(true);
    const names = new Set(spec.paint);
    const paintMats: { mat: THREE.MeshStandardMaterial; original: THREE.Color }[] = [];
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const swap = (m: THREE.Material) => {
        if (!names.has(m.name)) return m;
        const c = m.clone() as THREE.MeshStandardMaterial;
        paintMats.push({ mat: c, original: c.color.clone() });
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    // sit the wheels on the floor and centre it on the turntable
    object.scale.setScalar(spec.scale);
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    object.position.set(-center.x, FLOOR_Y - box.min.y, -center.z);
    return { object, paintMats };
  }, [scene, spec]);

  useEffect(() => {
    for (const { mat, original } of paintMats) {
      if (spec.fixedColor) mat.color.set(spec.fixedColor);
      else if (paint.id === "factory") mat.color.copy(original);
      else mat.color.set(paint.hex);
    }
  }, [paintMats, paint, spec.fixedColor]);

  return <primitive object={object} />;
}

/** Shown in place of the car if its .glb is missing, instead of crashing the screen. */
function MissingModel({ url }: { url: string }) {
  return (
    <Html center>
      <div className="max-w-xs whitespace-normal bg-black/90 px-5 py-3 text-center ring-1 ring-[#ff2d3d]/60">
        <p className="text-[11px] font-black tracking-[0.2em] text-[#ff2d3d]">MODEL NOT FOUND</p>
        <p className="mt-1 text-xs text-white/70">
          Put the file at <span className="font-mono text-amber-400">public{url}</span>
        </p>
      </div>
    </Html>
  );
}

/** Studio lighting built in code, so the garage works offline (no HDR download). */
function StudioLights() {
  return (
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={3} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={2} position={[-6, 2, 1]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} />
      <Lightformer form="rect" intensity={2} position={[6, 2, -1]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
      <Lightformer form="ring" color="#ff2d3d" intensity={2.5} position={[0, 1.5, -7]} scale={3} />
      <Lightformer form="rect" color="#fbbf24" intensity={1.2} position={[0, 1, 7]} scale={[6, 1.5, 1]} />
    </Environment>
  );
}

function GarageTurntable({ accent }: { accent: string }) {
  return (
    <group position={[0, -0.56, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <Ring args={[2.35, 2.42, 64]}>
        <meshBasicMaterial color={accent} transparent opacity={0.85} toneMapped={false} />
      </Ring>
      <Ring args={[2.68, 2.7, 64]}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.18} toneMapped={false} />
      </Ring>
    </group>
  );
}

function GarageStage({ carId, url, view, paint }: { carId: string; url: string; view: CameraView; paint: PaintOption }) {
  return (
    <Canvas camera={{ position: CAMERA_PRESETS.OVERVIEW, fov: 33 }} dpr={[1, 2]}>
      <color attach="background" args={["#060608"]} />
      <fog attach="fog" args={["#060608", 11, 24]} />
      <ambientLight intensity={0.35} />
      <spotLight position={[5, 8, 4]} angle={0.4} penumbra={1} intensity={120} color="#fff7ed" />
      <pointLight position={[-5, 1.5, -3]} intensity={45} color="#ff2d3d" />
      <pointLight position={[5, 1.5, -4]} intensity={45} color={paint.accent} />

      <StudioLights />
      <ModelErrorBoundary key={url} name={url} fallback={<MissingModel url={url} />}>
        <Suspense fallback={<StageLoader />}>
          <Car carId={carId} url={url} paint={paint} />
        </Suspense>
      </ModelErrorBoundary>

      <GarageTurntable accent={paint.accent} />
      <ContactShadows position={[0, -0.55, 0]} opacity={0.9} blur={2.4} scale={14} far={4} />
      <CameraRig view={view} />
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        minDistance={3.2}
        maxDistance={7.5}
        autoRotate={view === "OVERVIEW"}
        autoRotateSpeed={0.6}
        minPolarAngle={Math.PI / 3.4}
        maxPolarAngle={Math.PI / 2.12}
      />
    </Canvas>
  );
}

/* ---------- HUD helpers ---------- */
function StatRow({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Zap }) {
  const capped = Math.min(100, value);
  return (
    <div className="flex items-center gap-2.5">
      <Icon size={13} className="shrink-0 text-amber-400" />
      <span className="w-16 text-[11px] font-bold tracking-wider text-white/60">{label}</span>
      <div className="h-1.5 flex-1 bg-white/10">
        <motion.div
          className="h-full bg-gradient-to-r from-amber-400 to-[#ff2d3d]"
          animate={{ width: `${capped}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>
      <span className="w-7 text-right text-xs font-black tabular-nums text-white">{capped}</span>
    </div>
  );
}

/* ---------- main garage screen ---------- */
export default function OverdriveGarage({
  onBackToLobby,
  cash: externalCash,
  setCash: setExternalCash,
  equippedCarId: externalEquippedId,
  setEquippedCarId: setExternalEquippedId,
  paintId,
  setPaintId,
}: {
  onBackToLobby?: () => void;
  cash?: number;
  setCash?: React.Dispatch<React.SetStateAction<number>>;
  equippedCarId?: string;
  setEquippedCarId?: (id: string) => void;
  paintId?: string;
  setPaintId?: (id: string) => void;
}) {
  const [localCash, setLocalCash] = useState(125400);
  const cash = externalCash ?? localCash;
  const setCash = setExternalCash ?? setLocalCash;

  const [localEquippedId, setLocalEquippedId] = useState(() => {
    try {
      return localStorage.getItem("overdrive.lan.car") || "hypercar";
    } catch {
      return "hypercar";
    }
  });
  const equippedCarId = resolveId(externalEquippedId ?? localEquippedId);
  const setEquippedCarId = (id: string) => {
    rememberForLan(id);
    (setExternalEquippedId ?? setLocalEquippedId)(id);
  };

  const [localPaintId, setLocalPaintId] = useState(PAINTS[0].id);
  const activePaintId = paintId ?? localPaintId;
  const setActivePaintId = setPaintId ?? setLocalPaintId;
  const selectedPaint = PAINTS.find((p) => p.id === activePaintId) ?? PAINTS[0];

  const [carIdx, setCarIdx] = useState(() => {
    const idx = GARAGE_CARS.findIndex((c) => c.id === equippedCarId);
    return idx === -1 ? 0 : idx;
  });
  const [cameraView, setCameraView] = useState<CameraView>("OVERVIEW");
  const [activePanel, setActivePanel] = useState<"TUNING" | "PAINT">("TUNING");

  const [ownedIds, setOwnedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(GARAGE_CARS.map((c) => [c.id, c.owned]))
  );

  // Upgrade levels per car (0 to 5)
  const [levels, setLevels] = useState<Record<string, Record<UpgradeKey, number>>>({
    hypercar: { engine: 3, turbo: 2, nitro: 4, tires: 2 },
    "track-day-coupe": { engine: 1, turbo: 2, nitro: 1, tires: 3 },
  });

  const car = GARAGE_CARS[carIdx];
  useEffect(() => {
    const n = GARAGE_CARS.length;
    useGLTF.preload(GARAGE_CARS[(carIdx + 1) % n].modelUrl);
    useGLTF.preload(GARAGE_CARS[(carIdx - 1 + n) % n].modelUrl);
  }, [carIdx]);
  const isOwned = Boolean(ownedIds[car.id]);
  const carUpgrades = levels[car.id] || { engine: 0, turbo: 0, nitro: 0, tires: 0 };
  const isEquipped = equippedCarId === car.id;

  const computedStats = {
    speed: car.baseStats.speed + carUpgrades.engine * 2,
    accel: car.baseStats.accel + carUpgrades.turbo * 2,
    nitro: car.baseStats.nitro + carUpgrades.nitro * 2,
    handling: car.baseStats.handling + carUpgrades.tires * 2,
  };

  const handleUpgrade = (key: UpgradeKey, baseCost: number) => {
    const currentLv = carUpgrades[key];
    const cost = Math.round(baseCost * (1 + currentLv * 0.35));
    if (!isOwned || currentLv >= 5 || cash < cost) return;

    setCash((c) => c - cost);
    setLevels((prev) => ({
      ...prev,
      [car.id]: { ...carUpgrades, [key]: currentLv + 1 },
    }));
  };

  const handleUnlockCar = () => {
    if (!car.price || isOwned || cash < car.price) return;
    setCash((c) => c - car.price!);
    setOwnedIds((prev) => ({ ...prev, [car.id]: true }));
    setEquippedCarId(car.id);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060608] font-['Rajdhani',_'Orbitron',_system-ui,_sans-serif] text-white select-none">
      {/* ambient glow */}
      <div className="pointer-events-none absolute -left-32 bottom-0 size-[580px] rounded-full bg-[#ff2d3d]/15 blur-[150px]" />
      <div className="pointer-events-none absolute right-24 top-0 size-[440px] rounded-full bg-amber-500/10 blur-[150px]" />

      {/* full-screen 3D showroom */}
      <div className="absolute inset-0">
        <GarageStage carId={car.id} url={car.modelUrl} view={cameraView} paint={selectedPaint} />
      </div>

      {/* TOP BAR: back button + title + cash */}
      <header className="absolute left-4 right-4 top-4 z-20 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-2 bg-zinc-950/90 px-4 py-2 text-xs font-black tracking-widest ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-amber-400 hover:text-black"
            style={{ clipPath: cut(9) }}
          >
            <ArrowLeft size={16} />
            <span>LOBBY</span>
          </button>

          <div>
            <span className="text-[10px] font-black tracking-[0.25em] text-amber-400">CUSTOMS & PERFORMANCE</span>
            <h1 className="text-xl font-black italic tracking-wider">THE GARAGE</h1>
          </div>
        </div>

        {/* Camera angle pills */}
        <div className="hidden items-center gap-1 bg-zinc-950/85 p-1 ring-1 ring-white/10 backdrop-blur-md md:flex">
          {(["OVERVIEW", "FRONT", "WHEELS", "REAR"] as CameraView[]).map((v) => (
            <button
              key={v}
              onClick={() => setCameraView(v)}
              className={`px-3 py-1 text-[11px] font-black tracking-widest transition-colors ${
                cameraView === v ? "bg-amber-400 text-black" : "text-white/55 hover:text-white"
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        {/* Balances */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center gap-2 bg-zinc-950/90 px-3.5 py-1.5 text-sm font-bold ring-1 ring-white/10"
            style={{ clipPath: cut(8) }}
          >
            <Coins size={15} className="text-amber-400" />
            <span className="tabular-nums">{cash.toLocaleString()}</span>
          </div>
          <div
            className="hidden items-center gap-2 bg-zinc-950/90 px-3.5 py-1.5 text-sm font-bold ring-1 ring-white/10 sm:flex"
            style={{ clipPath: cut(8) }}
          >
            <Gem size={15} className="text-sky-400" />
            <span className="tabular-nums">1,280</span>
          </div>
        </div>
      </header>

      {/* LEFT PANEL: Live Telemetry */}
      <aside
        className="absolute left-4 top-24 z-20 hidden w-72 bg-zinc-950/85 p-4 ring-1 ring-white/10 backdrop-blur-md lg:block"
        style={{ clipPath: cut(14) }}
      >
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
          <span className="text-xs font-black tracking-widest text-amber-400">{car.tier} SPEC</span>
          <span className="text-xs font-bold tabular-nums text-white/70">
            {car.maxKmh + carUpgrades.engine * 4} KM/H
          </span>
        </div>
        <div className="space-y-2.5">
          <StatRow label="TOP SPEED" value={computedStats.speed} icon={Gauge} />
          <StatRow label="ACCEL" value={computedStats.accel} icon={Zap} />
          <StatRow label="NITRO" value={computedStats.nitro} icon={Flame} />
          <StatRow label="HANDLING" value={computedStats.handling} icon={Cpu} />
        </div>
      </aside>

      {/* RIGHT PANEL: Tuning & Paint Studio */}
      <aside
        className="absolute bottom-28 right-4 top-20 z-20 flex w-80 flex-col bg-zinc-950/88 ring-1 ring-white/10 backdrop-blur-md"
        style={{ clipPath: cut(16) }}
      >
        {/* Tab Switcher */}
        <div className="grid grid-cols-2 border-b border-white/10">
          <button
            onClick={() => setActivePanel("TUNING")}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-black tracking-widest transition-colors ${
              activePanel === "TUNING"
                ? "border-b-2 border-amber-400 bg-white/5 text-amber-400"
                : "text-white/50 hover:text-white"
            }`}
          >
            <Wrench size={14} /> PERFORMANCE
          </button>
          <button
            onClick={() => setActivePanel("PAINT")}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-black tracking-widest transition-colors ${
              activePanel === "PAINT"
                ? "border-b-2 border-amber-400 bg-white/5 text-amber-400"
                : "text-white/50 hover:text-white"
            }`}
          >
            <Paintbrush size={14} /> WRAP & PAINT
          </button>
        </div>

        {/* Panel Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {activePanel === "TUNING" ? (
            <div className="space-y-3">
              {UPGRADES.map((u) => {
                const lv = carUpgrades[u.key];
                const maxed = lv >= 5;
                const cost = Math.round(u.cost * (1 + lv * 0.35));
                const affordable = cash >= cost;

                return (
                  <div key={u.key} className="bg-white/[0.03] p-3 ring-1 ring-white/10" style={{ clipPath: cut(8) }}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-black tracking-wider">{u.label}</span>
                      <span className="text-[11px] font-bold text-amber-400">STAGE {lv}/5</span>
                    </div>

                    {/* 5-segment stage pips */}
                    <div className="mb-3 grid grid-cols-5 gap-1">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <div key={idx} className={`h-1.5 ${idx < lv ? "bg-amber-400" : "bg-white/10"}`} />
                      ))}
                    </div>

                    <button
                      disabled={!isOwned || maxed || !affordable}
                      onClick={() => handleUpgrade(u.key, u.cost)}
                      className={`w-full py-1.5 text-xs font-black tracking-widest transition-colors ${
                        !isOwned
                          ? "cursor-not-allowed bg-white/5 text-white/30"
                          : maxed
                          ? "bg-emerald-500/20 text-emerald-400"
                          : affordable
                          ? "bg-amber-400 text-black hover:bg-white"
                          : "cursor-not-allowed bg-white/5 text-white/35"
                      }`}
                      style={{ clipPath: cut(6) }}
                    >
                      {!isOwned ? "LOCKED" : maxed ? "MAXED OUT" : `UPGRADE · ${cost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] font-bold tracking-widest text-white/50">METALLIC & MATTE FINISHES</p>
              {PAINTS.map((p) => {
                const active = selectedPaint.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setActivePaintId(p.id)}
                    className={`flex w-full items-center justify-between p-3 text-left ring-1 transition-colors ${
                      active ? "bg-white/10 ring-amber-400" : "bg-white/[0.03] ring-white/10 hover:bg-white/5"
                    }`}
                    style={{ clipPath: cut(8) }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="size-7 rounded-full ring-2 ring-white/20"
                        style={{ background: `linear-gradient(135deg, ${p.hex} 60%, ${p.accent} 100%)` }}
                      />
                      <div>
                        <p className="text-sm font-black">{p.name}</p>
                        <p className="text-[10px] font-bold tracking-widest text-white/45">
                          {p.id === "factory" ? "ORIGINAL COLOUR" : "FACTORY COAT"}
                        </p>
                      </div>
                    </div>
                    {active && <Check size={16} className="text-amber-400" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* BOTTOM BAR: Car Carousel + Equip / Purchase CTA */}
      <footer className="absolute bottom-5 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-4">
        {/* Car Switcher */}
        <div className="flex items-center gap-2">
          <button
            aria-label="Previous vehicle"
            onClick={() => setCarIdx((i) => (i - 1 + GARAGE_CARS.length) % GARAGE_CARS.length)}
            className="grid size-12 place-items-center bg-zinc-950/90 ring-1 ring-white/15 hover:bg-amber-400 hover:text-black"
            style={{ clipPath: cut(9) }}
          >
            <ChevronLeft size={20} />
          </button>

          <div
            className="flex min-w-64 items-center justify-between gap-6 bg-zinc-950/90 px-5 py-2.5 ring-1 ring-white/15 backdrop-blur-md"
            style={{ clipPath: cut(12) }}
          >
            <div>
              <span className="text-[10px] font-black tracking-[0.22em] text-amber-400">{car.tier} CLASS</span>
              <h2 className="text-xl font-black italic tracking-wider">{car.name}</h2>
            </div>
            <span className="text-xs font-bold text-white/45">
              {carIdx + 1}/{GARAGE_CARS.length}
            </span>
          </div>

          <button
            aria-label="Next vehicle"
            onClick={() => setCarIdx((i) => (i + 1) % GARAGE_CARS.length)}
            className="grid size-12 place-items-center bg-zinc-950/90 ring-1 ring-white/15 hover:bg-amber-400 hover:text-black"
            style={{ clipPath: cut(9) }}
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Primary Action Button */}
        {isOwned ? (
          <button
            onClick={() => setEquippedCarId(car.id)}
            className={`flex h-14 items-center gap-2.5 px-10 text-lg font-black italic tracking-widest transition-colors ${
              isEquipped
                ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/50"
                : "bg-amber-400 text-black hover:bg-white"
            }`}
            style={{ clipPath: "polygon(18px 0, 100% 0, calc(100% - 18px) 100%, 0 100%)" }}
          >
            {isEquipped ? (
              <>
                <Check size={20} strokeWidth={3} /> EQUIPPED FOR RACE
              </>
            ) : (
              <>
                <Sparkles size={18} /> SELECT RIDE
              </>
            )}
          </button>
        ) : (
          <button
            disabled={!car.price || cash < car.price}
            onClick={handleUnlockCar}
            className={`flex h-14 items-center gap-2.5 px-10 text-lg font-black italic tracking-widest ${
              car.price && cash >= car.price
                ? "bg-[#ff2d3d] text-white hover:bg-white hover:text-black"
                : "cursor-not-allowed bg-white/10 text-white/35"
            }`}
            style={{ clipPath: "polygon(18px 0, 100% 0, calc(100% - 18px) 100%, 0 100%)" }}
          >
            <Lock size={18} /> UNLOCK · {car.price?.toLocaleString()}
          </button>
        )}
      </footer>
    </div>
  );
}