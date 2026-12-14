import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Coins,
  Crown,
  Flame,
  Footprints,
  Gem,
  HardHat,
  Layers,
  Lock,
  Shield,
  Shirt,
  Sparkles,
  Ticket,
  UserCheck,
  X,
  Zap,
} from "lucide-react";

type TierReward = {
  label: string;
  sub?: string;
  cashValue?: number;
  kind: "CASH" | "TICKET" | "CORE" | "WRAP" | "BUNDLE";
};

type PassLevelRow = {
  level: number;
  isCap?: boolean;
  free: TierReward;
  premium: TierReward;
};

type BundlePiece = {
  id: string;
  slot: "HEAD" | "TORSO" | "LEGS" | "BOOTS" | "GEAR";
  name: string;
};

type Mission = {
  id: string;
  title: string;
  progress: number;
  goal: number;
  bpExp: number;
  claimed: boolean;
};

const BUNDLE_CONTAINS: BundlePiece[] = [
  { id: "b1", slot: "HEAD", name: "Syndicate Crown Visor" },
  { id: "b2", slot: "TORSO", name: "Obsidian Desert Jacket" },
  { id: "b3", slot: "LEGS", name: "Tactical Drifter Greaves" },
  { id: "b4", slot: "BOOTS", name: "Apex Grip Striders" },
  { id: "b5", slot: "GEAR", name: "Crimson Core Pack" },
];

const PASS_LEVELS: PassLevelRow[] = [
  {
    level: 1,
    free: { label: "5,000 Cash", sub: "Starter", cashValue: 5000, kind: "CASH" },
    premium: { label: "Syndicate Crown", sub: "Bundle Piece", kind: "BUNDLE" },
  },
  {
    level: 25,
    free: { label: "x2 Tickets", sub: "7d", kind: "TICKET" },
    premium: { label: "Crimson Core", sub: "Boost", kind: "CORE" },
  },
  {
    level: 50,
    free: { label: "15,000 Cash", sub: "Payout", cashValue: 15000, kind: "CASH" },
    premium: { label: "Solar Gold Wrap", sub: "Garage", kind: "WRAP" },
  },
  {
    level: 96,
    free: { label: "25,000 Cash", sub: "Payout", cashValue: 25000, kind: "CASH" },
    premium: { label: "x50 Crates", sub: "Locked", kind: "CORE" },
  },
  {
    level: 97,
    free: { label: "10,000 Cash", sub: "Payout", cashValue: 10000, kind: "CASH" },
    premium: { label: "x3 Tickets", sub: "24h", kind: "TICKET" },
  },
  {
    level: 98,
    free: { label: "x500 Cash", sub: "Bonus", cashValue: 500, kind: "CASH" },
    premium: { label: "x20 Crates", sub: "Locked", kind: "CORE" },
  },
  {
    level: 99,
    free: { label: "Hyper Core", sub: "Tuning", kind: "CORE" },
    premium: { label: "x5 Tickets", sub: "24h", kind: "TICKET" },
  },
  {
    level: 100,
    isCap: true,
    free: { label: "x5 Tickets", sub: "24h", kind: "TICKET" },
    premium: { label: "OBSIDIAN V12 BUNDLE", sub: "Grand Prize", kind: "BUNDLE" },
  },
];

const INITIAL_MISSIONS: Mission[] = [
  { id: "m1", title: "Finish 2 Squad Races in Night Circuit", progress: 2, goal: 2, bpExp: 100, claimed: false },
  { id: "m2", title: "Reach 380+ KM/H on straightaways", progress: 1, goal: 2, bpExp: 75, claimed: false },
  { id: "m3", title: "Earn 30,000 Cash in any game mode", progress: 30000, goal: 30000, bpExp: 100, claimed: false },
];

const cut = (n = 10) =>
  `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

function SlotIcon({ slot }: { slot: BundlePiece["slot"] }) {
  switch (slot) {
    case "HEAD":
      return <Crown size={16} className="text-amber-400" />;
    case "TORSO":
      return <Shirt size={16} className="text-amber-400" />;
    case "LEGS":
      return <Layers size={16} className="text-amber-400" />;
    case "BOOTS":
      return <Footprints size={16} className="text-amber-400" />;
    case "GEAR":
      return <HardHat size={16} className="text-amber-400" />;
  }
}

function RewardGlyph({ kind }: { kind: TierReward["kind"] }) {
  switch (kind) {
    case "CASH":
      return <Coins size={20} className="text-amber-400" />;
    case "TICKET":
      return <Ticket size={20} className="text-sky-400" />;
    case "CORE":
      return <Zap size={20} className="text-[#ff2d3d]" />;
    case "WRAP":
      return <Sparkles size={20} className="text-amber-300" />;
    case "BUNDLE":
      return <Crown size={22} className="text-amber-400" />;
  }
}

export default function OverdrivePass({
  onBackToLobby,
  cash,
  setCash,
  avatarSrc,
}: {
  onBackToLobby: () => void;
  cash: number;
  setCash: React.Dispatch<React.SetStateAction<number>>;
  avatarSrc?: string;
}) {
  const [bpExp, setBpExp] = useState(0); // Matches "BP EXP 0 / 100" template default
  const [unlockedPremium, setUnlockedPremium] = useState(false);
  const [claimedFree, setClaimedFree] = useState<Record<number, boolean>>({});
  const [claimedPremium, setClaimedPremium] = useState<Record<number, boolean>>({});
  const [selectedPiece, setSelectedPiece] = useState<BundlePiece>(BUNDLE_CONTAINS[0]);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [missions, setMissions] = useState<Mission[]>(INITIAL_MISSIONS);

  const currentLevel = Math.min(100, Math.floor(bpExp / 100) + 1);
  const expInBar = bpExp % 100;
  const PREMIUM_COST = 9000; // Matches 9-unit accent price in template adapted to your Cash economy

  const handleQuickLevelBoost = () => {
    const boostCost = 2500;
    if (cash < boostCost || currentLevel >= 100) return;
    setCash((c) => c - boostCost);
    setBpExp((prev) => prev + 100);
  };

  const handleUnlockPremium = () => {
    if (unlockedPremium || cash < PREMIUM_COST) return;
    setCash((c) => c - PREMIUM_COST);
    setUnlockedPremium(true);
  };

  const handleClaim = (row: PassLevelRow, track: "FREE" | "PREMIUM") => {
    if (row.level > currentLevel) return;
    if (track === "FREE" && !claimedFree[row.level]) {
      setClaimedFree((prev) => ({ ...prev, [row.level]: true }));
      if (row.free.cashValue) setCash((c) => c + row.free.cashValue!);
    }
    if (track === "PREMIUM" && unlockedPremium && !claimedPremium[row.level]) {
      setClaimedPremium((prev) => ({ ...prev, [row.level]: true }));
      if (row.premium.cashValue) setCash((c) => c + row.premium.cashValue!);
    }
  };

  const handleClaimMission = (id: string) => {
    const m = missions.find((x) => x.id === id);
    if (!m || m.claimed || m.progress < m.goal) return;
    setBpExp((prev) => prev + m.bpExp);
    setMissions((prev) => prev.map((x) => (x.id === id ? { ...x, claimed: true } : x)));
  };

  return (
    <div className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#060608] font-['Rajdhani',_'Orbitron',_system-ui,_sans-serif] text-white select-none">
      <style>{`
        .od-scroll {
          scrollbar-width: thin;
          scrollbar-color: #fbbf24 rgba(255, 255, 255, 0.06);
        }
        .od-scroll::-webkit-scrollbar {
          width: 5px;
          height: 6px;
        }
        .od-scroll::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 999px;
        }
        .od-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(90deg, #fbbf24, #ff2d3d);
          border-radius: 999px;
        }
      `}</style>

      {/* Atmospheric desert/syndicate backdrop glow */}
      <div className="pointer-events-none absolute -left-24 bottom-0 size-[540px] rounded-full bg-[#ff2d3d]/15 blur-[150px]" />
      <div className="pointer-events-none absolute right-10 top-0 size-[480px] rounded-full bg-amber-500/20 blur-[150px]" />

      {/* TOP BAR: Back + Level + BP EXP Bar + Unlock Premium CTA */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 pt-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-1.5 bg-zinc-950/90 px-3.5 py-2 text-xs font-black tracking-widest ring-1 ring-white/15 transition-colors hover:bg-amber-400 hover:text-black"
            style={{ clipPath: cut(8) }}
          >
            <ArrowLeft size={15} />
            <span>LOBBY</span>
          </button>

          {/* Current Level Badge (mirrors "Lv.1" top-left) */}
          <div className="flex items-baseline gap-1 bg-zinc-950/90 px-3.5 py-1.5 ring-1 ring-white/10">
            <span className="text-xs font-black text-amber-400">Lv.</span>
            <span className="text-2xl font-black italic tabular-nums">{currentLevel}</span>
          </div>

          {/* BP EXP Progress Bar + Level Boost Button */}
          <div className="flex items-center gap-2 bg-zinc-950/90 px-3.5 py-2 ring-1 ring-white/10">
            <span className="grid size-4 place-items-center bg-amber-400 text-[10px] font-black text-black">
              ?
            </span>
            <span className="text-xs font-black tracking-wider text-white/80">BP EXP</span>
            <span className="text-xs font-bold tabular-nums text-amber-300">{expInBar} / 100</span>
            <div className="h-2.5 w-28 overflow-hidden bg-white/10 sm:w-40">
              <motion.div
                className="h-full bg-gradient-to-r from-amber-400 to-[#ff2d3d]"
                animate={{ width: `${expInBar}%` }}
              />
            </div>
            <button
              title="Boost +1 Level (2,500 Cash)"
              onClick={handleQuickLevelBoost}
              className="grid size-6 place-items-center bg-amber-400 text-black hover:bg-white"
              style={{ clipPath: cut(4) }}
            >
              <Zap size={13} strokeWidth={3} />
            </button>
          </div>

          {/* Season Timer Pill (mirrors "30d 5h LIMITED EDITION") */}
          <div className="hidden items-center gap-2 bg-black/70 px-3 py-1.5 text-[11px] font-bold ring-1 ring-white/10 md:flex">
            <span className="tabular-nums text-white/85">30d 5h</span>
            <span className="bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-amber-300">
              LIMITED EDITION
            </span>
          </div>
        </div>

        {/* Right: Cash + Unlock Premium Button (mirrors "Unlock Premium with 9") */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center gap-2 bg-zinc-950/90 px-3.5 py-1.5 text-sm font-bold ring-1 ring-white/10"
            style={{ clipPath: cut(7) }}
          >
            <Coins size={15} className="text-amber-400" />
            <span className="tabular-nums">{cash.toLocaleString()}</span>
          </div>

          <button
            disabled={unlockedPremium || cash < PREMIUM_COST}
            onClick={handleUnlockPremium}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-black tracking-wider transition-colors ${
              unlockedPremium
                ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/40"
                : cash >= PREMIUM_COST
                ? "bg-gradient-to-r from-amber-400 to-[#ff2d3d] text-black hover:brightness-110"
                : "cursor-not-allowed bg-white/10 text-white/35"
            }`}
            style={{ clipPath: cut(8) }}
          >
            {unlockedPremium ? (
              <>
                <Check size={14} strokeWidth={3} />
                <span>PREMIUM UNLOCKED</span>
              </>
            ) : (
              <>
                <Crown size={14} />
                <span>Unlock Premium with</span>
                <span className="bg-black/25 px-1.5 py-0.5 tabular-nums">{PREMIUM_COST.toLocaleString()}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* MAIN STAGE: Left Track + Center/Right Bundle & Showcase */}
      <div className="relative z-10 my-2 grid flex-1 grid-cols-1 gap-3 overflow-hidden px-4 sm:px-6 lg:grid-cols-12">
        {/* LEFT & CENTER (7 cols): FREE + PREMIUM Horizontal Level Matrix */}
        <div className="flex flex-col justify-center overflow-hidden lg:col-span-7">
          <div className="od-scroll flex overflow-x-auto pb-2">
            {/* Fixed Left Track Headers (mirrors "FREE" & "PREMIUM" stacked banners) */}
            <div className="sticky left-0 z-10 flex w-24 shrink-0 flex-col gap-2 pr-2">
              <div className="h-6" /> {/* Spacer for Lv. header row */}
              <div
                className="flex h-28 flex-col items-center justify-center bg-zinc-900/95 ring-1 ring-white/15"
                style={{ clipPath: cut(8) }}
              >
                <span className="text-xs font-black tracking-widest text-amber-400">FREE</span>
              </div>
              <div
                className="flex h-28 flex-col items-center justify-center gap-1 bg-gradient-to-b from-amber-400/20 to-[#ff2d3d]/20 ring-1 ring-amber-400/40"
                style={{ clipPath: cut(8) }}
              >
                {!unlockedPremium && <Lock size={14} className="text-amber-300" />}
                <span className="text-[11px] font-black tracking-widest text-amber-300">PREMIUM</span>
              </div>
            </div>

            {/* Level Columns */}
            <div className="flex gap-2">
              {PASS_LEVELS.map((row) => {
                const reached = row.level <= currentLevel;
                const freeDone = Boolean(claimedFree[row.level]);
                const premDone = Boolean(claimedPremium[row.level]);

                return (
                  <div key={row.level} className="flex w-28 shrink-0 flex-col gap-2">
                    {/* Level Header */}
                    <div className="flex h-6 items-center justify-center bg-zinc-900/90 text-xs font-black tracking-wider ring-1 ring-white/10">
                      <span className={row.isCap ? "text-amber-400" : "text-white/80"}>
                        {row.isCap ? `LV.${row.level}` : `Lv.${row.level}`}
                      </span>
                    </div>

                    {/* FREE Slot */}
                    <button
                      disabled={!reached || freeDone}
                      onClick={() => handleClaim(row, "FREE")}
                      className={`group relative flex h-28 flex-col items-center justify-between p-2 text-center ring-1 transition-colors ${
                        freeDone
                          ? "bg-emerald-500/10 ring-emerald-400/40"
                          : reached
                          ? "bg-zinc-900/90 ring-amber-400/50 hover:bg-zinc-800"
                          : "bg-zinc-950/75 ring-white/10 opacity-80"
                      }`}
                      style={{ clipPath: cut(8) }}
                    >
                      <span className="text-[10px] font-bold text-white/45">{row.free.sub}</span>
                      <RewardGlyph kind={row.free.kind} />
                      <span className="text-[11px] font-black leading-tight text-white">
                        {freeDone ? "CLAIMED" : row.free.label}
                      </span>
                    </button>

                    {/* PREMIUM Slot */}
                    <button
                      disabled={!unlockedPremium || !reached || premDone}
                      onClick={() => handleClaim(row, "PREMIUM")}
                      className={`group relative flex h-28 flex-col items-center justify-between p-2 text-center ring-1 transition-colors ${
                        premDone
                          ? "bg-emerald-500/15 ring-emerald-400/50"
                          : unlockedPremium && reached
                          ? "bg-gradient-to-b from-amber-400/20 to-[#ff2d3d]/20 ring-amber-400 hover:brightness-110"
                          : "bg-zinc-950/80 ring-amber-400/20"
                      }`}
                      style={{ clipPath: cut(8) }}
                    >
                      <div className="flex w-full items-center justify-between text-[10px] font-bold text-white/50">
                        <span>{row.premium.sub}</span>
                        {(!unlockedPremium || !reached) && !premDone && <Lock size={11} className="text-white/40" />}
                      </div>
                      <RewardGlyph kind={row.premium.kind} />
                      <span className="text-[11px] font-black leading-tight text-amber-200">
                        {premDone ? "CLAIMED" : row.premium.label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT (5 cols): "BUNDLE CONTAINS" Column + Standing Character Showcase */}
        <div className="grid grid-cols-12 items-center gap-3 lg:col-span-5">
          {/* BUNDLE CONTAINS Stack (mirrors the 5-box vertical stack in template) */}
          <div className="col-span-5 flex flex-col gap-1.5">
            <div className="bg-zinc-900/95 px-2.5 py-1 text-[10px] font-black tracking-widest text-amber-300 ring-1 ring-white/15">
              BUNDLE CONTAINS
            </div>
            {BUNDLE_CONTAINS.map((piece) => {
              const active = selectedPiece.id === piece.id;
              return (
                <button
                  key={piece.id}
                  onClick={() => setSelectedPiece(piece)}
                  className={`flex items-center gap-2.5 bg-zinc-950/90 p-2 text-left ring-1 transition-colors ${
                    active ? "ring-amber-400 bg-amber-400/10" : "ring-white/10 hover:bg-white/5"
                  }`}
                  style={{ clipPath: cut(6) }}
                >
                  <SlotIcon slot={piece.slot} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-[11px] font-black text-white">{piece.name}</p>
                    <p className="text-[9px] font-bold tracking-wider text-white/45">{piece.slot}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Character / Bundle Showcase Frame */}
          <div
            className="relative col-span-7 flex h-full min-h-[260px] flex-col justify-between overflow-hidden bg-gradient-to-b from-amber-500/10 via-zinc-950/80 to-black p-4 ring-1 ring-amber-400/30"
            style={{ clipPath: cut(16) }}
          >
            <div className="flex items-center justify-between">
              <span className="bg-[#ff2d3d] px-2 py-0.5 text-[10px] font-black tracking-widest text-white">
                GRAND BUNDLE
              </span>
              <span className="text-[11px] font-bold text-amber-300">{selectedPiece.slot}</span>
            </div>

            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Syndicate Bundle Showcase"
                className="mx-auto max-h-56 object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.9)]"
              />
            ) : (
              <div className="my-auto flex flex-col items-center justify-center text-center">
                <div className="grid size-20 place-items-center rounded-full bg-amber-400/10 ring-1 ring-amber-400/40">
                  <Crown size={36} className="text-amber-400" />
                </div>
                <p className="mt-3 text-base font-black italic tracking-wider text-amber-300">
                  {selectedPiece.name}
                </p>
                <p className="mt-0.5 text-[11px] text-white/55">Click any piece on the left to inspect</p>
              </div>
            )}

            <div className="border-t border-white/10 pt-2 text-[11px] text-white/65">
              Unlock at <span className="font-black text-amber-400">LV. 100</span> or jump tiers with BP EXP.
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR: Missions Trigger (bottom-left) + Quick Cash/Gem status */}
      <footer className="relative z-20 flex items-center justify-between px-4 pb-3 sm:px-6">
        <button
          onClick={() => setMissionsOpen(true)}
          className="flex items-center gap-2 bg-zinc-950/95 px-4 py-2 text-xs font-black tracking-widest text-amber-300 ring-1 ring-amber-400/40 transition-colors hover:bg-amber-400 hover:text-black"
          style={{ clipPath: cut(8) }}
        >
          <ClipboardList size={15} />
          <span>MISSIONS ({missions.filter((m) => !m.claimed && m.progress >= m.goal).length} READY)</span>
        </button>

        <div className="flex items-center gap-4 text-[11px] font-bold text-white/50">
          <span className="flex items-center gap-1">
            <Flame size={12} className="text-[#ff2d3d]" /> SEASON 3 ACTIVE
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <Gem size={12} className="text-sky-400" /> 1,280
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            <UserCheck size={12} className="text-emerald-400" /> {unlockedPremium ? "PREMIUM" : "FREE TIER"}
          </span>
        </div>
      </footer>

      {/* MISSIONS DRAWER (keeps main pass layout faithful to the screenshot) */}
      <AnimatePresence>
        {missionsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-start bg-black/75 p-4 backdrop-blur-xs sm:items-center sm:justify-center"
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="w-full max-w-lg bg-zinc-950 p-5 ring-1 ring-amber-400/50"
              style={{ clipPath: cut(14) }}
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Shield size={18} className="text-amber-400" />
                  <h2 className="text-lg font-black italic tracking-wider">PASS MISSIONS</h2>
                </div>
                <button
                  onClick={() => setMissionsOpen(false)}
                  aria-label="Close missions"
                  className="grid size-8 place-items-center bg-white/10 hover:bg-[#ff2d3d]"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3">
                {missions.map((m) => {
                  const done = m.progress >= m.goal;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 bg-white/[0.03] p-3 ring-1 ring-white/10"
                    >
                      <div className="flex-1">
                        <p className="text-xs font-black text-white">{m.title}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 bg-white/10">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${Math.min(100, (m.progress / m.goal) * 100)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold tabular-nums text-white/55">
                            {m.progress}/{m.goal}
                          </span>
                        </div>
                      </div>

                      <button
                        disabled={!done || m.claimed}
                        onClick={() => handleClaimMission(m.id)}
                        className={`px-3 py-1.5 text-[11px] font-black tracking-wider ${
                          m.claimed
                            ? "bg-emerald-500/20 text-emerald-400"
                            : done
                            ? "bg-amber-400 text-black hover:bg-white"
                            : "bg-white/5 text-white/30"
                        }`}
                      >
                        {m.claimed ? "CLAIMED" : `+${m.bpExp} EXP`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}