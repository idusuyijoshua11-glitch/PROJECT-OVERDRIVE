import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Box,
  Check,
  Coins,
  Cpu,
  Crown,
  Flame,
  Gem,
  Layers,
  PackageOpen,
  Shield,
  Sparkles,
  Ticket,
  Zap,
} from "lucide-react";

type Rarity = "RARE" | "EPIC" | "MYTHIC";
type VaultCategory = "ALL" | "OUTFITS" | "FX & WRAPS" | "BOOSTERS" | "BLUEPRINTS";
type ItemKind = Exclude<VaultCategory, "ALL">;

type VaultItem = {
  id: string;
  name: string;
  code: string;
  category: ItemKind;
  rarity: Rarity;
  quantity: number;
  maxStack?: number;
  summary: string;
  statTag: string;
  cashValue?: number;
};

type CrateDrop = {
  title: string;
  rarity: Rarity;
  cashReward: number;
  tag: string;
};

const INITIAL_VAULT_ITEMS: VaultItem[] = [
  {
    id: "v-suit-1",
    name: "SYNDICATE NIGHT SHELL",
    code: "GEAR-S03",
    category: "OUTFITS",
    rarity: "MYTHIC",
    quantity: 1,
    summary: "Carbon-weave streetwear shell with reactive crimson trim for night circuit runs.",
    statTag: "+10% CREW REP",
  },
  {
    id: "v-suit-2",
    name: "APEX PILOT RIG",
    code: "GEAR-09",
    category: "OUTFITS",
    rarity: "EPIC",
    quantity: 1,
    summary: "Reinforced racing suit engineered for high-G cornering and cockpit telemetry.",
    statTag: "DRIVER CLASS A",
  },
  {
    id: "v-fx-1",
    name: "CRIMSON AFTERBURNER",
    code: "FX-RED",
    category: "FX & WRAPS",
    rarity: "MYTHIC",
    quantity: 1,
    summary: "High-heat crimson exhaust plume and slipstream embers during stage-3 nitro.",
    statTag: "NITRO FX",
  },
  {
    id: "v-fx-2",
    name: "24K SOLAR CHROME",
    code: "WRAP-24K",
    category: "FX & WRAPS",
    rarity: "EPIC",
    quantity: 1,
    summary: "Mirror-finish gold metallic coat tuned for showroom spotlights and night grids.",
    statTag: "CHASSIS COAT",
  },
  {
    id: "v-bst-1",
    name: "2X CASH OVERDRIVE",
    code: "BST-CASH",
    category: "BOOSTERS",
    rarity: "EPIC",
    quantity: 4,
    summary: "Activates an instant 15,000 Cash syndicate payout from your reserve vault.",
    statTag: "+15,000 CASH",
    cashValue: 15000,
  },
  {
    id: "v-bst-2",
    name: "HYPER-NITRO INJECTOR",
    code: "BST-N2O",
    category: "BOOSTERS",
    rarity: "RARE",
    quantity: 6,
    summary: "Pre-race purge charge that grants an instant 5,000 Cash tuning credit.",
    statTag: "+5,000 CASH",
    cashValue: 5000,
  },
  {
    id: "v-bp-1",
    name: "OBSIDIAN V12 BLUEPRINT",
    code: "BP-V12",
    category: "BLUEPRINTS",
    rarity: "MYTHIC",
    quantity: 18,
    maxStack: 25,
    summary: "Collect 25 precision chassis blueprints to assemble the Obsidian V12 in the Garage.",
    statTag: "18 / 25 PARTS",
  },
  {
    id: "v-bp-2",
    name: "VENOM GT-R ECU CORE",
    code: "BP-GTR",
    category: "BLUEPRINTS",
    rarity: "EPIC",
    quantity: 12,
    maxStack: 15,
    summary: "Forged ECU schematics used to unlock high-output stage tuning modules.",
    statTag: "12 / 15 PARTS",
  },
];

const CRATE_POOL: CrateDrop[] = [
  { title: "SYNDICATE VAULT PAYOUT", rarity: "MYTHIC", cashReward: 35000, tag: "JACKPOT DROP" },
  { title: "MIDNIGHT CIRCUIT STASH", rarity: "EPIC", cashReward: 18000, tag: "RARE CACHE" },
  { title: "STREET TUNER BUNDLE", rarity: "RARE", cashReward: 9500, tag: "STANDARD DROP" },
  { title: "APEX OVERDRIVE RESERVE", rarity: "MYTHIC", cashReward: 28000, tag: "HIGH ROLLER" },
];

const CATEGORIES: VaultCategory[] = ["ALL", "OUTFITS", "FX & WRAPS", "BOOSTERS", "BLUEPRINTS"];

const RARITY_STYLES: Record<
  Rarity,
  { badge: string; border: string; glow: string; text: string }
> = {
  RARE: {
    badge: "bg-sky-500/20 text-sky-300 ring-sky-400/40",
    border: "ring-sky-400/35",
    glow: "shadow-[0_0_32px_rgba(56,189,248,0.16)]",
    text: "text-sky-300",
  },
  EPIC: {
    badge: "bg-purple-500/20 text-purple-300 ring-purple-400/40",
    border: "ring-purple-400/45",
    glow: "shadow-[0_0_36px_rgba(192,132,252,0.2)]",
    text: "text-purple-300",
  },
  MYTHIC: {
    badge: "bg-[#ff2d3d]/25 text-amber-300 ring-amber-400/60",
    border: "ring-amber-400/60",
    glow: "shadow-[0_0_44px_rgba(255,45,61,0.28)]",
    text: "text-amber-400",
  },
};

const cut = (n = 12) =>
  `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

function CategoryIcon({ category, size = 18 }: { category: ItemKind; size?: number }) {
  switch (category) {
    case "OUTFITS":
      return <Shield size={size} className="text-amber-400" />;
    case "FX & WRAPS":
      return <Flame size={size} className="text-[#ff2d3d]" />;
    case "BOOSTERS":
      return <Zap size={size} className="text-amber-300" />;
    case "BLUEPRINTS":
      return <Cpu size={size} className="text-sky-400" />;
  }
}

export default function OverdriveVault({
  onBackToLobby,
  cash,
  setCash,
}: {
  onBackToLobby: () => void;
  cash: number;
  setCash: React.Dispatch<React.SetStateAction<number>>;
}) {
  const [category, setCategory] = useState<VaultCategory>("ALL");
  const [items, setItems] = useState<VaultItem[]>(INITIAL_VAULT_ITEMS);
  const [selectedId, setSelectedId] = useState<string>(INITIAL_VAULT_ITEMS[0].id);
  const [equippedBySlot, setEquippedBySlot] = useState<Record<string, string>>({
    OUTFITS: "v-suit-1",
    "FX & WRAPS": "v-fx-1",
  });

  const [crates, setCrates] = useState(3);
  const [openingCrate, setOpeningCrate] = useState(false);
  const [lastDrop, setLastDrop] = useState<CrateDrop | null>(null);

  const visibleItems =
    category === "ALL" ? items : items.filter((item) => item.category === category);

  const selectedItem =
    items.find((item) => item.id === selectedId) ?? visibleItems[0] ?? items[0];

  const isEquipped =
    selectedItem && equippedBySlot[selectedItem.category] === selectedItem.id;

  const handleEquipToggle = (item: VaultItem) => {
    if (item.category !== "OUTFITS" && item.category !== "FX & WRAPS") return;
    setEquippedBySlot((prev) => ({
      ...prev,
      [item.category]: prev[item.category] === item.id ? "" : item.id,
    }));
  };

  const handleUseBooster = (item: VaultItem) => {
    if (item.category !== "BOOSTERS" || item.quantity <= 0) return;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, quantity: x.quantity - 1 } : x))
    );
    if (item.cashValue) {
      setCash((c) => c + item.cashValue!);
    }
  };

  const handleOpenCrate = () => {
    if (crates <= 0 || openingCrate) return;
    setOpeningCrate(true);
    setCrates((c) => c - 1);

    window.setTimeout(() => {
      const rolled = CRATE_POOL[Math.floor(Math.random() * CRATE_POOL.length)];
      setLastDrop(rolled);
      setCash((c) => c + rolled.cashReward);
      setOpeningCrate(false);
    }, 650);
  };

  return (
    <div className="relative flex h-screen w-screen flex-col justify-between overflow-hidden bg-[#060608] p-4 font-['Rajdhani',_'Orbitron',_system-ui,_sans-serif] text-white select-none sm:p-5">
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
        .od-scroll::-webkit-scrollbar-thumb:hover {
          background: #fbbf24;
        }
      `}</style>

      {/* AAA ambient lighting */}
      <div className="pointer-events-none absolute -left-32 bottom-0 size-[580px] rounded-full bg-[#ff2d3d]/15 blur-[155px]" />
      <div className="pointer-events-none absolute right-20 top-0 size-[460px] rounded-full bg-amber-500/15 blur-[155px]" />

      {/* TOP BAR */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-2 bg-zinc-950/90 px-4 py-2 text-xs font-black tracking-widest ring-1 ring-white/15 transition-colors hover:bg-amber-400 hover:text-black"
            style={{ clipPath: cut(9) }}
          >
            <ArrowLeft size={16} />
            <span>LOBBY</span>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="bg-amber-400 px-1.5 py-0.5 text-[10px] font-black tracking-widest text-black">
                ARMORY
              </span>
              <span className="text-[10px] font-black tracking-[0.25em] text-amber-400">
                GEAR · BOOSTERS · CRATES
              </span>
            </div>
            <h1 className="text-2xl font-black italic tracking-wider">THE VAULT</h1>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="od-scroll flex max-w-full overflow-x-auto bg-zinc-950/90 p-1 ring-1 ring-white/10">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`whitespace-nowrap px-3.5 py-1.5 text-[11px] font-black tracking-widest transition-colors ${
                  active
                    ? "bg-amber-400 text-black"
                    : "text-white/55 hover:text-white"
                }`}
                style={{ clipPath: cut(6) }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Balances */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center gap-2 bg-zinc-950/90 px-3.5 py-2 text-sm font-bold ring-1 ring-white/10"
            style={{ clipPath: cut(8) }}
          >
            <Coins size={15} className="text-amber-400" />
            <span className="tabular-nums">{cash.toLocaleString()}</span>
          </div>
          <div
            className="hidden items-center gap-2 bg-zinc-950/90 px-3.5 py-2 text-sm font-bold ring-1 ring-white/10 sm:flex"
            style={{ clipPath: cut(8) }}
          >
            <Gem size={15} className="text-sky-400" />
            <span className="tabular-nums">1,280</span>
          </div>
          <div
            className="hidden items-center gap-2 bg-zinc-950/90 px-3.5 py-2 text-sm font-bold ring-1 ring-white/10 md:flex"
            style={{ clipPath: cut(8) }}
          >
            <Ticket size={15} className="text-[#ff2d3d]" />
            <span className="tabular-nums">14</span>
          </div>
        </div>
      </header>

      {/* MAIN GRID: Left Item Matrix + Center Crate Bay + Right Live Inspector */}
      <div className="relative z-10 my-3 grid flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-12">
        {/* LEFT (6 cols): Inventory Grid */}
        <section className="od-scroll grid auto-rows-max grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:col-span-6">
          {visibleItems.map((item) => {
            const isSelected = selectedItem?.id === item.id;
            const equipped = equippedBySlot[item.category] === item.id;
            const rStyle = RARITY_STYLES[item.rarity];

            return (
              <button
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`flex flex-col justify-between bg-zinc-950/90 p-3.5 text-left ring-1 transition-all ${
                  isSelected
                    ? "bg-white/[0.06] ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.14)]"
                    : `${rStyle.border} hover:bg-white/[0.03]`
                }`}
                style={{ clipPath: cut(11) }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="grid size-10 shrink-0 place-items-center bg-white/[0.04] ring-1 ring-white/10"
                      style={{ clipPath: cut(7) }}
                    >
                      <CategoryIcon category={item.category} />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold tracking-widest text-white/45">
                        {item.code}
                      </span>
                      <h3 className="text-sm font-black tracking-wide text-white">
                        {item.name}
                      </h3>
                    </div>
                  </div>

                  <span
                    className={`px-1.5 py-0.5 text-[9px] font-black tracking-widest ring-1 ${rStyle.badge}`}
                  >
                    {item.rarity}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
                  <span className="font-bold text-amber-300/90">{item.statTag}</span>
                  {equipped ? (
                    <span className="flex items-center gap-1 font-black text-emerald-400">
                      <Check size={12} strokeWidth={3} /> EQUIPPED
                    </span>
                  ) : item.maxStack ? (
                    <span className="font-bold tabular-nums text-white/60">
                      {item.quantity}/{item.maxStack}
                    </span>
                  ) : (
                    <span className="font-bold tabular-nums text-white/60">
                      x{item.quantity}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </section>

        {/* CENTER (3 cols): Syndicate Crate Unboxer */}
        <aside
          className="flex flex-col justify-between bg-gradient-to-b from-zinc-900/90 via-zinc-950/95 to-black p-4 ring-1 ring-[#ff2d3d]/40 lg:col-span-3"
          style={{ clipPath: cut(15) }}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 bg-[#ff2d3d] px-2 py-0.5 text-[10px] font-black tracking-widest text-white">
                <PackageOpen size={11} /> SUPPLY DROP
              </span>
              <span className="text-xs font-black tabular-nums text-amber-400">
                {crates} CRATES
              </span>
            </div>
            <h2 className="mt-2 text-lg font-black italic tracking-wider">
              SYNDICATE CRATES
            </h2>
            <p className="mt-1 text-xs text-white/60">
              Crack open high-voltage crates for instant Cash payouts and rare drop tags.
            </p>
          </div>

          <div className="my-3 flex flex-1 flex-col items-center justify-center border border-white/10 bg-white/[0.02] p-4 text-center">
            <motion.div
              animate={
                openingCrate
                  ? { rotate: [-8, 8, -8, 8, 0], scale: [1, 1.1, 1] }
                  : { rotate: 0, scale: 1 }
              }
              transition={{ duration: 0.5 }}
              className="grid size-20 place-items-center bg-gradient-to-br from-amber-400/20 to-[#ff2d3d]/20 ring-1 ring-amber-400/50"
              style={{ clipPath: cut(12) }}
            >
              <Box size={38} className="text-amber-400" />
            </motion.div>

            <AnimatePresence mode="wait">
              {lastDrop && !openingCrate ? (
                <motion.div
                  key={lastDrop.title + lastDrop.cashReward}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3"
                >
                  <span className={`text-[10px] font-black tracking-widest ${RARITY_STYLES[lastDrop.rarity].text}`}>
                    {lastDrop.tag} · {lastDrop.rarity}
                  </span>
                  <p className="text-sm font-black text-white">{lastDrop.title}</p>
                  <p className="mt-0.5 text-xs font-black text-emerald-400">
                    +{lastDrop.cashReward.toLocaleString()} CASH CREDITED
                  </p>
                </motion.div>
              ) : (
                <p className="mt-3 text-xs font-bold tracking-wider text-white/45">
                  {openingCrate ? "DECRYPTING CACHE..." : "READY TO UNBOX"}
                </p>
              )}
            </AnimatePresence>
          </div>

          <button
            disabled={crates <= 0 || openingCrate}
            onClick={handleOpenCrate}
            className={`w-full py-2.5 text-xs font-black italic tracking-widest transition-colors ${
              crates > 0 && !openingCrate
                ? "bg-gradient-to-r from-[#ff2d3d] to-amber-400 text-black hover:brightness-110"
                : "cursor-not-allowed bg-white/10 text-white/30"
            }`}
            style={{ clipPath: cut(8) }}
          >
            {openingCrate ? "OPENING..." : crates > 0 ? "OPEN CRATE" : "NO CRATES LEFT"}
          </button>
        </aside>

        {/* RIGHT (3 cols): Selected Item Inspector */}
        {selectedItem && (
          <aside
            className={`flex flex-col justify-between bg-zinc-950/92 p-5 ring-1 backdrop-blur-md lg:col-span-3 ${
              RARITY_STYLES[selectedItem.rarity].border
            } ${RARITY_STYLES[selectedItem.rarity].glow}`}
            style={{ clipPath: cut(16) }}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black tracking-[0.22em] text-amber-400">
                  {selectedItem.category}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-black tracking-widest ring-1 ${
                    RARITY_STYLES[selectedItem.rarity].badge
                  }`}
                >
                  {selectedItem.rarity}
                </span>
              </div>

              <div
                className="my-4 flex h-36 flex-col items-center justify-center border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-4 text-center"
                style={{ clipPath: cut(12) }}
              >
                <CategoryIcon category={selectedItem.category} size={42} />
                <span className="mt-2 text-[10px] font-black tracking-[0.2em] text-white/50">
                  {selectedItem.statTag}
                </span>
              </div>

              <h2 className="text-xl font-black italic tracking-wider text-white">
                {selectedItem.name}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-white/65">
                {selectedItem.summary}
              </p>

              {selectedItem.maxStack && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-[10px] font-black tracking-wider text-white/55">
                    <span>ASSEMBLY PROGRESS</span>
                    <span className="tabular-nums text-amber-400">
                      {selectedItem.quantity} / {selectedItem.maxStack}
                    </span>
                  </div>
                  <div className="h-2 bg-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-[#ff2d3d]"
                      style={{
                        width: `${Math.min(
                          100,
                          (selectedItem.quantity / selectedItem.maxStack) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-2">
              {(selectedItem.category === "OUTFITS" ||
                selectedItem.category === "FX & WRAPS") && (
                <button
                  onClick={() => handleEquipToggle(selectedItem)}
                  className={`flex w-full items-center justify-center gap-2 py-2.5 text-xs font-black italic tracking-widest transition-colors ${
                    isEquipped
                      ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/50"
                      : "bg-amber-400 text-black hover:bg-white"
                  }`}
                  style={{ clipPath: cut(8) }}
                >
                  {isEquipped ? (
                    <>
                      <Check size={15} strokeWidth={3} /> EQUIPPED
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} /> EQUIP ITEM
                    </>
                  )}
                </button>
              )}

              {selectedItem.category === "BOOSTERS" && (
                <button
                  disabled={selectedItem.quantity <= 0}
                  onClick={() => handleUseBooster(selectedItem)}
                  className={`flex w-full items-center justify-center gap-2 py-2.5 text-xs font-black italic tracking-widest transition-colors ${
                    selectedItem.quantity > 0
                      ? "bg-amber-400 text-black hover:bg-white"
                      : "cursor-not-allowed bg-white/10 text-white/30"
                  }`}
                  style={{ clipPath: cut(8) }}
                >
                  <Zap size={15} />
                  <span>
                    {selectedItem.quantity > 0
                      ? `USE BOOSTER (${selectedItem.quantity} LEFT)`
                      : "DEPLETED"}
                  </span>
                </button>
              )}

              {selectedItem.category === "BLUEPRINTS" && (
                <div
                  className="flex w-full items-center justify-center gap-2 bg-white/[0.04] py-2.5 text-xs font-black tracking-widest text-white/55 ring-1 ring-white/10"
                  style={{ clipPath: cut(8) }}
                >
                  <Layers size={14} className="text-sky-400" />
                  <span>
                    {selectedItem.quantity >= (selectedItem.maxStack ?? 25)
                      ? "READY TO ASSEMBLE"
                      : "COLLECT MORE IN RACES"}
                  </span>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* BOTTOM STATUS BAR */}
      <footer className="relative z-10 flex items-center justify-between text-[11px] font-bold tracking-wider text-white/45">
        <span>OVERDRIVE VAULT · ALL REWARDS SYNCED WITH PROFILE</span>
        <span className="flex items-center gap-1.5 text-amber-300/80">
          <Crown size={12} /> AAA CUSTOMS INVENTORY
        </span>
      </footer>
    </div>
  );
}