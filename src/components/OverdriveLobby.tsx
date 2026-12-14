import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Html,
  MeshReflectorMaterial,
  OrbitControls,
  useGLTF,
  useProgress,
} from "@react-three/drei";
import { AnimatePresence, motion } from "framer-motion";
import * as THREE from "three";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Flag,
  Flame,
  Gauge,
  Gem,
  Globe,
  Home,
  LogOut,
  Medal,
  Monitor,
  Plus,
  Settings,
  Shield,
  Swords,
  Ticket,
  UserPlus,
  Users,
  Vault,
  Wifi,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { PAINTS } from "./OverdriveGarage";

/* ───────────────────────── types & data ───────────────────────── */

type Friend = {
  id: string;
  name: string;
  status: "online" | "in-race" | "offline";
  level: number;
  rank: string;
};

type News = { id: string; title: string; body: string; tag: string };

export type TabKey = "LOBBY" | "GARAGE" | "PASS" | "VAULT";
export type ModeId = "street-duel" | "lan";

type CarSpec = {
  id: string;
  name: string;
  tier: "APEX" | "ELITE" | "PRO";
  modelUrl: string;
  topSpeed: number;
  accel: number;
  nitro: number;
  maxKmh: number;
};

const CARS: CarSpec[] = [
  { id: "c1", name: "Venom GT-R", tier: "APEX", modelUrl: "/models/hypercar.glb", topSpeed: 94, accel: 88, nitro: 96, maxKmh: 412 },
  { id: "c2", name: "Phantom Black", tier: "ELITE", modelUrl: "/models/hypercar.glb", topSpeed: 84, accel: 92, nitro: 85, maxKmh: 374 },
  { id: "c3", name: "Obsidian V12", tier: "APEX", modelUrl: "/models/hypercar.glb", topSpeed: 98, accel: 91, nitro: 94, maxKmh: 428 },
];

const FRIENDS: Friend[] = [
  { id: "1", name: "TundeX", status: "online", level: 42, rank: "Legend" },
  { id: "2", name: "NitroQueen", status: "in-race", level: 57, rank: "Apex" },
  { id: "3", name: "Chidi_GT", status: "online", level: 31, rank: "Master" },
  { id: "4", name: "Ayo.Drift", status: "offline", level: 24, rank: "Pro" },
  { id: "5", name: "LagosRacer", status: "offline", level: 18, rank: "Rookie" },
];

const NEWS: News[] = [
  { id: "n1", tag: "SEASON 3", title: "Midnight Syndicate", body: "New street circuits, 4 hypercars, and a full ranked reset." },
  { id: "n2", tag: "EVENT", title: "2X Cash Weekend", body: "Double payouts in every squad run until Sunday midnight." },
  { id: "n3", tag: "PATCH", title: "Nitro Tuning", body: "Clean drifts and near-misses now recharge boost 15% faster." },
];

const TABS: { key: TabKey; icon: typeof Home }[] = [
  { key: "LOBBY", icon: Home },
  { key: "GARAGE", icon: Wrench },
  { key: "PASS", icon: Medal },
  { key: "VAULT", icon: Vault },
];

const MODES: {
  id: ModeId;
  title: string;
  tag: string;
  color: string;
  icon: typeof Swords;
  tagIcon: typeof Globe;
}[] = [
  { id: "street-duel", title: "STREET DUEL", tag: "ONLINE · 1V1", color: "#FFC21A", icon: Swords, tagIcon: Globe },
  { id: "lan", title: "LAN MULTIPLAYER", tag: "LOCAL NETWORK", color: "#38BDF8", icon: Wifi, tagIcon: Monitor },
];

const STATUS_COLOR: Record<Friend["status"], string> = {
  online: "#34D399",
  "in-race": "#FFC21A",
  offline: "#71717A",
};

const STATUS_LABEL: Record<Friend["status"], string> = {
  online: "ONLINE",
  "in-race": "RACING",
  offline: "OFFLINE",
};

const cut = (n = 12) =>
  `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

/* Shared surfaces so every HUD piece looks like one system */
const GLASS = "bg-[#0c0c0f]/65 border border-white/10 backdrop-blur-md";
const ICON_BTN =
  "grid size-11 shrink-0 place-items-center border border-white/10 bg-[#0c0c0f]/70 text-white transition-colors hover:border-white/30 hover:bg-white/10";

/* ───────────────────────── 3D stage ───────────────────────── */

function StageLoader() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-2 whitespace-nowrap border border-white/10 bg-black/80 px-5 py-3">
        <span className="text-[11px] font-bold tracking-[0.3em] text-[#FFC21A]">PREPARING RIDE</span>
        <div className="h-[3px] w-32 bg-white/10">
          <div className="h-full bg-[#FFC21A] transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </Html>
  );
}

function Car({ url, tint }: { url: string; tint: string }) {
  const { scene } = useGLTF(url);
  useEffect(() => {
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m instanceof THREE.MeshStandardMaterial && m.name?.toLowerCase().includes("body")) {
          m.color.set(tint);
        }
      });
    });
  }, [scene, tint]);
  return <primitive object={scene} scale={1.08} position={[0, -0.55, 0]} />;
}

/* Polished garage floor that reflects the car, plus overhead light strips */
function Garage() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.56, 0]}>
        <planeGeometry args={[40, 40]} />
        <MeshReflectorMaterial
          blur={[400, 120]}
          resolution={1024}
          mixBlur={1}
          mixStrength={18}
          roughness={0.85}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.3}
          color="#0b0b0e"
          metalness={0.6}
          mirror={0.6}
        />
      </mesh>
      {[-1.6, 0, 1.6].map((z) => (
        <mesh key={z} position={[0, 4.2, z]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[7, 0.06]} />
          <meshBasicMaterial color="#fff6e6" toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

function CarStage({ url, hex }: { url: string; hex: string }) {
  return (
    <Canvas camera={{ position: [4.6, 1.3, 5.6], fov: 32 }} dpr={[1, 2]} gl={{ antialias: true }}>
      <color attach="background" args={["#0d0e12"]} />
      <fog attach="fog" args={["#0d0e12", 9, 22]} />
      <ambientLight intensity={0.15} />
      <spotLight position={[0, 7, 0]} angle={0.55} penumbra={1} intensity={140} color="#fff3e0" />
      <pointLight position={[-6, 1.4, -2]} intensity={45} color="#ff2d3d" />
      <pointLight position={[6, 1.4, -3]} intensity={30} color="#38bdf8" />

      <Suspense fallback={<StageLoader />}>
        <Car url={url} tint={hex} />
      </Suspense>
      <Suspense fallback={null}>
        <Environment preset="city" environmentIntensity={0.6} />
      </Suspense>

      <Garage />
      <ContactShadows position={[0, -0.549, 0]} opacity={0.85} blur={2.2} scale={10} far={3} />

      <OrbitControls
        enablePan={false}
        enableZoom={false}
        autoRotate
        autoRotateSpeed={0.5}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={Math.PI / 2.1}
      />
    </Canvas>
  );
}

/* ───────────────────────── HUD pieces ───────────────────────── */

function StatBar({ icon: Icon, label, value }: { icon: typeof Gauge; label: string; value: number }) {
  const segments = "repeating-linear-gradient(90deg, var(--c) 0 13px, transparent 13px 16px)";
  return (
    <div className="flex items-center gap-3" title={label}>
      <Icon size={18} className="shrink-0 text-zinc-400" aria-label={label} />
      <div className="h-1.5 flex-1" style={{ background: segments, ["--c" as string]: "rgba(255,255,255,.1)" }}>
        <motion.div
          className="h-full"
          style={{ background: segments, ["--c" as string]: "#FFC21A" }}
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        />
      </div>
      <span className="w-7 text-right text-sm font-bold tabular-nums">{value}</span>
    </div>
  );
}

function Avatar({ name, src, size = 36, dim }: { name: string; src?: string; size?: number; dim?: boolean }) {
  return (
    <div
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-[#1b1c22] font-bold ${
        dim ? "text-zinc-500" : "text-white"
      }`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}
    </div>
  );
}

/* ───────────────────────── lobby ───────────────────────── */

export default function OverdriveLobby({
  username = "Joshy",
  level = 1,
  xpProgress = 0.72,
  avatarSrc,
  activeTab = "LOBBY",
  onSelectTab,
  selectedModeId,
  onSelectMode,
  onRace,
  onSignOut,
  onOpenSettings,
  onOpenStore,
  onInvite,
  cash = 1500,
  gems = 1280,
  tickets = 14,
  equippedCarId = "c2",
  paintId = "p1",
}: {
  username?: string;
  level?: number;
  xpProgress?: number;
  avatarSrc?: string;
  activeTab?: TabKey;
  onSelectTab?: (tab: TabKey) => void;
  selectedModeId?: ModeId;
  onSelectMode?: (id: ModeId) => void;
  onRace?: () => void;
  onSignOut?: () => void;
  onOpenSettings?: () => void;
  onOpenStore?: () => void;
  onInvite?: () => void;
  cash?: number;
  gems?: number;
  tickets?: number;
  equippedCarId?: string;
  paintId?: string;
}) {
  const [carIdx, setCarIdx] = useState(() => Math.max(0, CARS.findIndex((c) => c.id === equippedCarId)));
  const [crewOpen, setCrewOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [unread, setUnread] = useState(NEWS.length);

  useEffect(() => {
    const idx = CARS.findIndex((c) => c.id === equippedCarId);
    if (idx !== -1) setCarIdx(idx);
  }, [equippedCarId]);

  const car = CARS[carIdx];
  const paint = PAINTS.find((p) => p.id === paintId) ?? PAINTS[0];
  const onlineCount = FRIENDS.filter((f) => f.status !== "offline").length;
  const canRace = Boolean(onRace && selectedModeId);
  const overlayOpen = newsOpen || activeTab === "PASS" || activeTab === "VAULT";

  const prevCar = () => setCarIdx((i) => (i - 1 + CARS.length) % CARS.length);
  const nextCar = () => setCarIdx((i) => (i + 1) % CARS.length);

  // Enter = race, ←/→ = switch car (ignored while typing or when an overlay is open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (overlayOpen || t.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "Enter" && canRace) onRace?.();
      if (e.key === "ArrowLeft") prevCar();
      if (e.key === "ArrowRight") nextCar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlayOpen, canRace, onRace]);

  return (
    <div className="relative h-dvh w-full select-none overflow-hidden bg-[#050506] font-['Inter',system-ui,sans-serif] text-zinc-100">
      {/* 3D garage */}
      <div className="absolute inset-0">
        <CarStage url={car.modelUrl} hex={paint.hex} />
      </div>

      {/* film grain + vignette */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full opacity-[0.06]">
        <filter id="od-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#od-grain)" />
      </svg>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_75%_at_50%_45%,transparent_55%,rgba(0,0,0,.8)_100%)]" />

      {/* car switcher: pinned either side of the screen centre, where the car sits */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center">
        <div className="flex w-[min(56vw,760px)] justify-between">
          <button onClick={prevCar} aria-label="Previous car" className={`pointer-events-auto ${ICON_BTN} bg-[#0c0c0f]/50`}>
            <ChevronLeft size={18} />
          </button>
          <button onClick={nextCar} aria-label="Next car" className={`pointer-events-auto ${ICON_BTN} bg-[#0c0c0f]/50`}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div
        className="absolute inset-x-0 bottom-[150px] z-20 flex justify-center gap-2"
        aria-label={`Car ${carIdx + 1} of ${CARS.length}`}
      >
        {CARS.map((c, i) => (
          <span key={c.id} className={`h-1 transition-all ${i === carIdx ? "w-7 bg-[#FFC21A]" : "w-2.5 bg-white/25"}`} />
        ))}
      </div>

      {/*
        HUD: three independent rows, so a wide piece in one row can never squeeze another.
        top:    profile | tabs (centred) | wallet + icons
        middle: car info | (car)         | crew rail
        bottom: modes    | party         | race
        Rows ignore the pointer so the car stays draggable; each piece opts back in.
      */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col gap-6 px-9 pb-8 pt-6">
        <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-6">
        {/* ── TOP LEFT: profile ── */}
        <div className="pointer-events-auto flex items-center gap-3">
          <div className="relative">
            <div className="grid size-11 place-items-center overflow-hidden border border-white/15 bg-[#17181d] text-lg font-extrabold">
              {avatarSrc ? <img src={avatarSrc} alt="" className="size-full object-cover" /> : username.slice(0, 1).toUpperCase()}
            </div>
            <span className="absolute -bottom-1.5 -right-1.5 grid h-5 min-w-5 place-items-center bg-[#FFC21A] px-1 text-[11px] font-extrabold text-black">
              {level}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="max-w-40 truncate text-base font-bold">{username}</span>
              <Crown size={14} className="text-[#FFC21A]" aria-label="Apex rank" />
            </div>
            <div className="h-[3px] w-28 bg-white/10">
              <div className="h-full bg-[#FFC21A]" style={{ width: `${Math.round(xpProgress * 100)}%` }} />
            </div>
          </div>
        </div>

        {/* ── TOP CENTER: tabs ── */}
        <nav aria-label="Lobby sections" className="pointer-events-auto flex justify-center gap-1">
          {TABS.map(({ key, icon: Icon }) => {
            const on = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => onSelectTab?.(key)}
                aria-current={on ? "page" : undefined}
                className={`flex h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-xs font-bold tracking-[0.2em] transition-colors ${
                  on ? "border-[#FFC21A] bg-white/[0.06] text-white" : "border-transparent text-zinc-500 hover:text-white"
                }`}
              >
                <Icon size={16} />
                {key}
              </button>
            );
          })}
        </nav>

        {/* ── TOP RIGHT: wallet + icons ── */}
        <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-2">
          <div className={`flex h-11 items-center gap-4 pl-4 pr-1.5 ${GLASS}`}>
            <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums">
              <Coins size={16} className="text-[#FFC21A]" aria-label="Cash" />
              {cash.toLocaleString()}
            </span>
            <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums">
              <Gem size={16} className="text-sky-400" aria-label="Gems" />
              {gems.toLocaleString()}
            </span>
            <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums">
              <Ticket size={16} className="text-[#FF4D5B]" aria-label="Tickets" />
              {tickets.toLocaleString()}
            </span>
            <button
              onClick={onOpenStore}
              aria-label="Store"
              className="grid size-8 place-items-center bg-[#FFC21A] text-black transition-colors hover:bg-white"
            >
              <Plus size={15} strokeWidth={2.6} />
            </button>
          </div>
          <button
            onClick={() => {
              setNewsOpen(true);
              setUnread(0);
            }}
            aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
            className={`relative ${ICON_BTN}`}
          >
            <Bell size={18} />
            {unread > 0 && (
              <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-[#FF2D3D] ring-2 ring-[#0c0c0f]" />
            )}
          </button>
          <button onClick={onOpenSettings} aria-label="Settings" className={ICON_BTN}>
            <Settings size={18} />
          </button>
          {onSignOut && (
            <button
              onClick={onSignOut}
              aria-label="Sign out"
              className="grid size-11 shrink-0 place-items-center border border-[#FF4D5B]/40 bg-[#0c0c0f]/70 text-[#FF6B76] transition-colors hover:border-[#FF2D3D] hover:bg-[#FF2D3D] hover:text-white"
            >
              <LogOut size={17} />
            </button>
          )}
        </div>

        </header>

        <div className="flex min-h-0 flex-1 items-start justify-between gap-6">
        {/* ── MIDDLE LEFT: car info ── */}
        <section aria-label="Selected car" className="pointer-events-auto mt-6 flex w-72 shrink-0 flex-col gap-3.5">
          <span className="flex items-center gap-2 text-[11px] font-bold tracking-[0.3em] text-[#FFC21A]">
            <Shield size={14} />
            {car.tier} · {car.maxKmh} KM/H
          </span>
          <AnimatePresence mode="wait">
            <motion.h1
              key={car.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.2 }}
              className="m-0 font-['Barlow_Condensed',sans-serif] text-[52px] font-extrabold uppercase italic leading-[0.92] tracking-wide"
            >
              {car.name}
            </motion.h1>
          </AnimatePresence>
          <div className="mt-1.5 flex flex-col gap-3">
            <StatBar icon={Gauge} label="Top speed" value={car.topSpeed} />
            <StatBar icon={Zap} label="Acceleration" value={car.accel} />
            <StatBar icon={Flame} label="Nitro" value={car.nitro} />
          </div>
        </section>

        {/* ── MIDDLE RIGHT: crew rail ── */}
        <div className="pointer-events-auto relative mt-6 flex shrink-0 justify-end">
          <AnimatePresence>
            {crewOpen && (
              <motion.aside
                aria-label="Crew"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.18 }}
                className={`absolute right-16 top-0 w-64 ${GLASS} bg-[#0c0c0f]/85`}
              >
                <div className="border-b border-white/10 px-4 py-3 text-[11px] font-bold tracking-[0.3em]">CREW</div>
                <ul>
                  {FRIENDS.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/5">
                      <div className="flex flex-1 flex-col">
                        <span className={`text-sm font-semibold ${f.status === "offline" ? "text-zinc-500" : ""}`}>{f.name}</span>
                        <span className="text-[11px] text-zinc-500">
                          Lv {f.level} · {f.rank}
                        </span>
                      </div>
                      <span
                        className="text-[9px] font-bold tracking-[0.15em]"
                        style={{ color: f.status === "offline" ? "#8B8B95" : STATUS_COLOR[f.status] }}
                      >
                        {STATUS_LABEL[f.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.aside>
            )}
          </AnimatePresence>

          <div className={`flex w-[52px] flex-col items-center gap-2.5 py-2 ${GLASS}`}>
            <button
              onClick={() => setCrewOpen((v) => !v)}
              aria-label={`Crew, ${onlineCount} online`}
              aria-expanded={crewOpen}
              className={`relative grid size-11 place-items-center transition-colors ${crewOpen ? "text-[#FFC21A]" : "text-white hover:bg-white/10"}`}
            >
              <Users size={19} />
              <span className="absolute right-0.5 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-400 px-1 text-[10px] font-extrabold text-black">
                {onlineCount}
              </span>
            </button>
            <span className="h-px w-6 bg-white/10" />
            {FRIENDS.map((f) => (
              <div key={f.id} className="relative" title={`${f.name} · ${STATUS_LABEL[f.status]}`}>
                <Avatar name={f.name} dim={f.status === "offline"} />
                <span
                  className="absolute -bottom-px -right-px size-2.5 rounded-full ring-2 ring-[#0c0c0f]"
                  style={{ background: STATUS_COLOR[f.status] }}
                />
              </div>
            ))}
            <span className="h-px w-6 bg-white/10" />
            <button onClick={onInvite} aria-label="Invite to crew" className="grid size-11 place-items-center text-zinc-400 hover:bg-white/10 hover:text-white">
              <UserPlus size={19} />
            </button>
          </div>
        </div>

        </div>

        <div className="flex items-end gap-6">
        {/* ── BOTTOM LEFT: modes ── */}
        <div className="pointer-events-auto flex shrink-0 gap-3" role="radiogroup" aria-label="Game mode">
          {MODES.map((m) => {
            const on = selectedModeId === m.id;
            const Icon = m.icon;
            const TagIcon = m.tagIcon;
            return (
              <button
                key={m.id}
                role="radio"
                aria-checked={on}
                onClick={() => onSelectMode?.(m.id)}
                className={`flex h-[88px] w-[272px] items-center gap-4 border pl-5 pr-4 text-left backdrop-blur-md transition-colors ${
                  on ? "bg-[#1c1c22]/90" : "border-white/10 bg-[#0c0c0f]/60 hover:border-white/35"
                }`}
                style={on ? { borderColor: m.color, boxShadow: `inset 3px 0 0 ${m.color}` } : undefined}
              >
                <span className="grid size-12 shrink-0 place-items-center text-black" style={{ background: m.color }}>
                  <Icon size={22} strokeWidth={2.4} />
                </span>
                <span className="flex flex-col gap-1.5">
                  <span className="font-['Barlow_Condensed',sans-serif] text-[26px] font-extrabold italic leading-none">{m.title}</span>
                  <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em]" style={{ color: m.color }}>
                    <TagIcon size={12} strokeWidth={2.4} />
                    {m.tag}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* ── BOTTOM CENTER: party ── */}
        <div className="pointer-events-auto flex h-[88px] min-w-0 flex-1 items-center justify-center gap-3.5">
          <div className="relative" title={`${username} · Host · Ready`}>
            <Crown size={16} className="absolute -top-3 left-1/2 -translate-x-1/2 fill-[#FFC21A] text-[#FFC21A]" aria-label="Host" />
            <div className="rounded-full border-2 border-[#FFC21A]">
              <Avatar name={username} src={avatarSrc} size={52} />
            </div>
            <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-emerald-400 text-black" aria-label="Ready">
              <Check size={12} strokeWidth={3.5} />
            </span>
          </div>
          <span className="font-['Barlow_Condensed',sans-serif] text-lg font-extrabold italic text-zinc-500" aria-hidden>
            VS
          </span>
          <button
            onClick={onInvite}
            aria-label="Invite a racer"
            className="grid size-14 place-items-center rounded-full border-[1.5px] border-dashed border-white/30 bg-[#0c0c0f]/50 text-zinc-400 transition-colors hover:border-white/60 hover:text-white"
          >
            <UserPlus size={20} />
          </button>
        </div>

        {/* ── BOTTOM RIGHT: race ── */}
        <div className="pointer-events-auto flex shrink-0 justify-end">
          <button
            onClick={onRace}
            disabled={!canRace}
            title={canRace ? "Start race (Enter)" : "Choose a game mode first"}
            className="flex h-[100px] w-[330px] items-center justify-between bg-[#FFC21A] pl-10 pr-8 text-[#0a0a0a] shadow-[0_10px_50px_rgba(255,194,26,.25)] transition-colors hover:bg-[#FFD24D] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none"
            style={{ clipPath: cut(22) }}
          >
            <span className="flex items-center gap-3.5">
              <Flag size={34} strokeWidth={2.4} />
              <span className="font-['Barlow_Condensed',sans-serif] text-[60px] font-black italic leading-[0.85] tracking-wide">RACE</span>
            </span>
            <span className="border-[1.5px] border-current px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.15em]">
              {canRace ? "ENTER" : "PICK MODE"}
            </span>
          </button>
        </div>
        </div>
      </div>

      {/* PASS / VAULT overlay */}
      <AnimatePresence>
        {(activeTab === "PASS" || activeTab === "VAULT") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          >
            <div className={`w-full max-w-lg p-6 ${GLASS} bg-[#0c0c0f]/95`}>
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  {activeTab === "PASS" ? <Medal size={22} className="text-[#FFC21A]" /> : <Vault size={22} className="text-[#FFC21A]" />}
                  <div>
                    <span className="text-[10px] font-bold tracking-[0.3em] text-[#FFC21A]">SEASON 3</span>
                    <h2 className="font-['Barlow_Condensed',sans-serif] text-3xl font-extrabold italic leading-none">
                      {activeTab === "PASS" ? "SYNDICATE PASS" : "HIGH-ROLLER VAULT"}
                    </h2>
                  </div>
                </div>
                <button
                  onClick={() => onSelectTab?.("LOBBY")}
                  className="flex h-10 items-center gap-1.5 border border-white/15 px-3 text-xs font-bold tracking-widest hover:bg-white/10"
                >
                  <ArrowLeft size={14} /> LOBBY
                </button>
              </div>
              <p className="text-sm text-zinc-300">
                {activeTab === "PASS"
                  ? "Tier 28 / 50 unlocked. Next reward: Midnight Syndicate Nitro Trail & 25,000 Cash."
                  : `Crates & exclusive blueprints ready to claim. Current balance: ${cash.toLocaleString()} Cash.`}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulletin drawer */}
      <AnimatePresence>
        {newsOpen && (
          <>
            <motion.div
              className="absolute inset-0 z-50 bg-black/70 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNewsOpen(false)}
            />
            <motion.section
              role="dialog"
              aria-label="Game updates"
              className="absolute inset-y-0 right-0 z-[60] w-full max-w-md overflow-y-auto border-l border-white/10 bg-[#0a0a0d] p-6"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
            >
              <div className="mb-6 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold tracking-[0.3em]">
                  <Bell size={16} className="text-[#FFC21A]" /> BULLETIN
                </h2>
                <button aria-label="Close" onClick={() => setNewsOpen(false)} className={ICON_BTN}>
                  <X size={16} />
                </button>
              </div>
              <ul className="space-y-3">
                {NEWS.map((n) => (
                  <li key={n.id} className="border border-white/10 bg-white/[0.03] p-4">
                    <span className="text-[10px] font-bold tracking-[0.25em] text-[#FFC21A]">{n.tag}</span>
                    <h3 className="mt-1 text-base font-bold">{n.title}</h3>
                    <p className="text-sm text-zinc-400">{n.body}</p>
                  </li>
                ))}
              </ul>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}