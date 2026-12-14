
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Crown,
  Flag,
  Globe2,
  Radio,
  Shield,
  Trophy,
  Users,
  Zap,
  X,
} from "lucide-react";

type ModeId =
  | "grand-prix"
  | "street-duel"
  | "ladder"
  | "open-world"
  | "training"
  | "lan-multiplayer";

type ModeStatus = "ONLINE" | "OFFLINE" | "LAN";

type GameMode = {
  id: ModeId;
  number: string;
  name: string;
  subtitle: string;
  description: string;
  status: ModeStatus;
  category: string;
  players: string;
  location: string;
  image: string;
  features: string[];
};

type OverdriveModeHubProps = {
  onBackToLobby: () => void;
  onSelectMode: (mode: {
    id: string;
    name: string;
    status: ModeStatus;
  }) => void;
};

const MODES: GameMode[] = [
  {
    id: "grand-prix",
    number: "01",
    name: "GRAND PRIX",
    subtitle: "THE MAIN EVENT",
    description:
      "Enter the biggest competition in PROJECT OVERDRIVE. Compete against real drivers in organised championship events and fight your way to the podium.",
    status: "ONLINE",
    category: "CHAMPIONSHIP",
    players: "MULTIPLE DRIVERS",
    location: "ROTATING CIRCUITS",
    image: "/images/road/grand-prix.webp",
    features: [
      "Organised competitions",
      "Real-player racing",
      "Championship standings",
      "Podium rewards",
    ],
  },
  {
    id: "street-duel",
    number: "02",
    name: "STREET DUEL",
    subtitle: "ONE ROAD. TWO DRIVERS.",
    description:
      "Challenge another driver in an intense one-versus-one street race. There is nowhere to hide when the lights turn green.",
    status: "ONLINE",
    category: "1 VS 1",
    players: "2 DRIVERS",
    location: "CITY STREETS",
    image: "/images/road/street-duel.webp",
    features: [
      "One-versus-one races",
      "Real-player opponents",
      "Street circuits",
      "Head-to-head victories",
    ],
  },
  {
    id: "ladder",
    number: "03",
    name: "CLIMB THE LADDER",
    subtitle: "EARN YOUR POSITION.",
    description:
      "Take on real drivers, win competitive races and climb the rankings. Every victory brings you closer to the top.",
    status: "ONLINE",
    category: "RANKED",
    players: "REAL DRIVERS",
    location: "RANKED CIRCUITS",
    image: "/images/road/ladder.jfif",
    features: [
      "Ranked matchmaking",
      "Competitive divisions",
      "Season progression",
      "Ranking rewards",
    ],
  },
  {
    id: "open-world",
    number: "04",
    name: "OPEN WORLD",
    subtitle: "YOUR CITY. YOUR RULES.",
    description:
      "Enter a shared world with other drivers. Explore the city, discover locations and experience the streets together.",
    status: "ONLINE",
    category: "FREE ROAM",
    players: "SHARED WORLD",
    location: "OVERDRIVE CITY",
    image: "/images/road/open-world.jfif",
    features: [
      "Shared online world",
      "Free driving",
      "Explore the city",
      "Meet other drivers",
    ],
  },
  {
    id: "training",
    number: "05",
    name: "TRAINING",
    subtitle: "MASTER THE MACHINE.",
    description:
      "Practice your driving, learn the circuits and improve your skills against AI opponents. No internet connection required.",
    status: "OFFLINE",
    category: "AI RACING",
    players: "AI OPPONENTS",
    location: "TRAINING CIRCUITS",
    image: "/images/road/training.jfif",
    features: [
      "Offline racing",
      "AI opponents",
      "Driving practice",
      "Improve your skills",
    ],
  },
  {
    id: "lan-multiplayer",
    number: "06",
    name: "LAN MULTIPLAYER",
    subtitle: "YOUR NETWORK. YOUR RACE.",
    description:
      "Create a local racing room using your Wi-Fi or mobile hotspot. Invite friends using a QR code, room code or browser link and compete together without internet matchmaking.",
    status: "LAN",
    category: "LOCAL NETWORK",
    players: "UP TO 8 DRIVERS",
    location: "LOCAL RACE NETWORK",
    image: "/images/road/lan-multiplayer.webp",
    features: [
      "Host a local race",
      "Join using a room code",
      "QR code invitations",
      "Race without internet",
    ],
  },
];

const EVENTS = [
  { date: "12 DEC", name: "DOWNTOWN GRAND PRIX", time: "18:00" },
  { date: "14 DEC", name: "COASTAL CHAMPIONSHIP", time: "20:30" },
  { date: "18 DEC", name: "MIDNIGHT SPRINT", time: "21:00" },
];

function StatusIndicator({ status }: { status: ModeStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-[9px] font-black tracking-[2px] text-white/75">
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "ONLINE"
            ? "bg-emerald-400 shadow-[0_0_9px_#34d399]"
            : status === "LAN"
              ? "bg-cyan-400 shadow-[0_0_9px_#22d3ee]"
              : "bg-amber-400 shadow-[0_0_9px_#fbbf24]"
        }`}
      />
      {status}
    </span>
  );
}

function ModeImage({ mode }: { mode: GameMode }) {
  const [loaded, setLoaded] = useState(true);

  return (
    <>
      <div
        className={`absolute inset-0 mode-art mode-art-${mode.id} bg-gradient-to-br from-[#29201e] via-[#111114] to-black`}
      />
      {loaded && (
        <img
          src={mode.image}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setLoaded(false)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
      )}
    </>
  );
}

export default function OverdriveModeHub({
  onBackToLobby,
  onSelectMode,
}: OverdriveModeHubProps) {
  const [activeId, setActiveId] = useState<ModeId>("grand-prix");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const cardRefs = useRef<
    Partial<Record<ModeId, HTMLElement | null>>
  >({});

  const activeMode =
    MODES.find((mode) => mode.id === activeId) ?? MODES[0];

  const grandPrix = MODES[0];

  useEffect(() => {
    setImageFailed(false);
  }, [activeId]);

  const moveSelection = useCallback(
    (direction: "left" | "right" | "up" | "down") => {
      const current = cardRefs.current[activeId];
      if (!current) return;

      const currentRect = current.getBoundingClientRect();
      const currentX = currentRect.left + currentRect.width / 2;
      const currentY = currentRect.top + currentRect.height / 2;

      let bestId: ModeId | null = null;
      let bestScore = Infinity;

      for (const mode of MODES) {
        if (mode.id === activeId) continue;

        const element = cardRefs.current[mode.id];
        if (!element) continue;

        const rect = element.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - currentX;
        const dy = rect.top + rect.height / 2 - currentY;

        const valid =
          direction === "left"
            ? dx < -5
            : direction === "right"
              ? dx > 5
              : direction === "up"
                ? dy < -5
                : dy > 5;

        if (!valid) continue;

        const horizontal =
          direction === "left" || direction === "right";

        const score =
          Math.abs(horizontal ? dx : dy) +
          Math.abs(horizontal ? dy : dx) * 2;

        if (score < bestScore) {
          bestScore = score;
          bestId = mode.id;
        }
      }

      if (bestId !== null) {
        setActiveId(bestId);
        cardRefs.current[bestId]?.focus();
      }
    },
    [activeId]
  );

  const confirmSelection = useCallback(() => {
    onSelectMode({
      id: activeMode.id,
      name: activeMode.name,
      status: activeMode.status,
    });
  }, [activeMode, onSelectMode]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (detailsOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          setDetailsOpen(false);
        }
        return;
      }

      const directions = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
      } as const;

      const direction =
        directions[event.key as keyof typeof directions];

      if (direction) {
        event.preventDefault();
        moveSelection(direction);
      }

      if (event.key === "Enter") {
        event.preventDefault();
        setDetailsOpen(true);
      }

      if (event.key === "Escape") {
        event.preventDefault();
        onBackToLobby();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [detailsOpen, moveSelection, onBackToLobby]);

  const renderModeCard = (mode: GameMode) => {
    const selected = activeId === mode.id;

    return (
      <motion.button
        key={mode.id}
        ref={(element) => {
          cardRefs.current[mode.id] = element;
        }}
        type="button"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        onMouseEnter={() => setActiveId(mode.id)}
        onFocus={() => setActiveId(mode.id)}
        onClick={() => {
          setActiveId(mode.id);
          setDetailsOpen(true);
        }}
        className={`group relative isolate flex h-full min-h-[165px] w-full flex-col justify-between overflow-hidden rounded-xl border text-left transition-all duration-300 sm:min-h-[195px] ${
          selected
            ? "border-[#ff432e] shadow-[0_0_18px_rgba(255,67,46,0.15)]"
            : "border-white/10 hover:border-white/35"
        }`}
        aria-pressed={selected}
      >
        <ModeImage mode={mode} />

        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/15" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/40 to-transparent" />

        {selected && (
          <div className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[#ff432e]" />
        )}

        <div className="relative flex h-full flex-col justify-between p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold text-white/45">
              {mode.number} / 06
            </span>

            {selected && (
              <span className="grid h-6 w-6 place-items-center rounded-md bg-[#ff432e]">
                <Check size={13} strokeWidth={3} />
              </span>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center gap-2">
              <StatusIndicator status={mode.status} />
              <span className="text-[8px] font-black tracking-[1.5px] text-white/45">
                {mode.category}
              </span>
            </div>

            <h3 className="text-xl font-black italic leading-none tracking-tight text-white sm:text-2xl">
              {mode.name}
            </h3>

            <p className="mt-2 text-[9px] font-bold tracking-[1px] text-white/55">
              {mode.subtitle}
            </p>

            <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2">
              <span className="text-[8px] font-bold tracking-[1px] text-white/45">
                {mode.players}
              </span>

              <ChevronRight
                size={16}
                className="text-[#ff432e] transition-transform group-hover:translate-x-1"
              />
            </div>
          </div>
        </div>
      </motion.button>
    );
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#08090b] font-sans text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,61,39,0.13),transparent_45%),radial-gradient(ellipse_at_90%_100%,rgba(255,61,39,0.06),transparent_40%)]" />

      <div className="pointer-events-none absolute inset-0 opacity-[0.025] [background-image:linear-gradient(rgba(255,255,255,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.5)_1px,transparent_1px)] [background-size:50px_50px]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1700px] flex-col px-4 py-5 sm:px-7 sm:py-7 lg:px-10">
        <header className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-[#ff432e] shadow-[0_0_20px_rgba(255,67,46,0.2)]">
              <Flag size={21} strokeWidth={2.5} />
            </div>

            <div>
              <h1 className="text-lg font-black italic tracking-tight sm:text-xl">
                PROJECT <span className="text-[#ff432e]">OVERDRIVE</span>
              </h1>
              <p className="text-[8px] font-black tracking-[3px] text-white/35">
                MOTORSPORT DIVISION
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <div className="hidden items-center gap-2 sm:flex">
              <Radio size={14} className="text-emerald-400" />
              <span className="text-[9px] font-black tracking-[2px] text-white/45">
                SYSTEM READY
              </span>
            </div>

            <button
              onClick={onBackToLobby}
              className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2.5 text-[9px] font-black tracking-[1.5px] text-white/65 transition hover:border-[#ff432e] hover:bg-white/[0.04] hover:text-white sm:px-4"
            >
              <ArrowLeft size={14} />
              <span>BACK TO LOBBY</span>
            </button>
          </div>
        </header>

        <section className="mb-5 mt-6 flex items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-[9px] font-black tracking-[3px] text-[#ff432e]">
              THE WORLD OF OVERDRIVE
            </p>
            <h2 className="text-3xl font-black italic tracking-tight sm:text-4xl">
              SELECT <span className="text-white/30">YOUR MODE.</span>
            </h2>
          </div>

          <div className="hidden items-center gap-2 pb-1 text-[9px] font-bold tracking-[1.5px] text-white/35 md:flex">
            <Zap size={14} className="text-[#ff432e]" />
            CHOOSE YOUR NEXT CHALLENGE
          </div>
        </section>

        <section
          ref={(element) => {
            cardRefs.current["grand-prix"] = element;
          }}
          tabIndex={-1}
          className="group relative mb-6 min-h-[350px] overflow-hidden rounded-2xl border border-white/10 bg-[#111114] outline-none sm:min-h-[400px] lg:min-h-[430px]"
        >
          <ModeImage mode={grandPrix} />

          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/15" />
          <div className="absolute inset-y-0 left-0 w-1 bg-[#ff432e]" />

          <div className="absolute right-5 top-5 hidden items-center gap-2 rounded-lg border border-white/15 bg-black/35 px-3 py-2 backdrop-blur-sm sm:flex">
            <Trophy size={14} className="text-[#ff432e]" />
            <span className="text-[9px] font-black tracking-[2px] text-white/75">
              OVERDRIVE CHAMPIONSHIP
            </span>
          </div>

          <div className="relative flex min-h-[350px] flex-col justify-between p-5 sm:min-h-[400px] sm:p-8 lg:min-h-[430px] lg:p-10">
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-[#ff432e] px-3 py-1.5 text-[9px] font-black tracking-[2px]">
                FEATURED MODE
              </span>
              <StatusIndicator status="ONLINE" />
            </div>

            <div className="max-w-2xl">
              <div className="mb-3 flex items-center gap-3">
                <span className="font-mono text-xs font-bold tracking-[2px] text-[#ff432e]">
                  01
                </span>
                <span className="h-px w-10 bg-[#ff432e]" />
                <span className="text-[9px] font-black tracking-[3px] text-white/55">
                  THE MAIN EVENT
                </span>
              </div>

              <h3 className="text-5xl font-black italic leading-[0.82] tracking-[-3px] sm:text-6xl lg:text-7xl">
                GRAND
                <br />
                <span className="text-[#ff432e]">PRIX.</span>
              </h3>

              <p className="mt-5 max-w-lg text-xs leading-6 text-white/65 sm:text-sm">
                The ultimate Overdrive competition. Enter organised
                championships, race against real drivers and fight for
                the podium.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setActiveId("grand-prix");
                    setDetailsOpen(true);
                  }}
                  className="group flex items-center gap-4 rounded-lg bg-[#ff432e] px-6 py-4 text-[10px] font-black tracking-[2px] shadow-[0_0_25px_rgba(255,67,46,0.2)] transition hover:bg-[#ff5946]"
                >
                  EXPLORE GRAND PRIX
                  <ArrowRight
                    size={17}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </button>

                <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-4 py-3">
                  <Users size={15} className="text-white/55" />
                  <span className="text-[9px] font-black tracking-[1px] text-white/70">
                    REAL DRIVERS
                  </span>
                </div>
              </div>
            </div>

            <div className="absolute bottom-6 right-7 hidden text-right lg:block">
              <p className="text-[8px] font-black tracking-[3px] text-white/30">
                OVERDRIVE SERIES
              </p>
              <p className="mt-1 text-3xl font-black italic text-white/15">
                2026
              </p>
            </div>
          </div>
        </section>

        <section className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-[9px] font-black tracking-[3px] text-[#ff432e]">
              MORE WAYS TO RACE
            </p>
            <h3 className="mt-1 text-lg font-black italic tracking-tight sm:text-xl">
              CHOOSE YOUR CHALLENGE
            </h3>
          </div>

          <span className="text-[9px] font-bold tracking-[1.5px] text-white/30">
            05 MODES AVAILABLE
          </span>
        </section>

        <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {MODES.slice(1).map((mode) => (
            <div key={mode.id} className="min-w-0">
              {renderModeCard(mode)}
            </div>
          ))}
        </section>

        <section className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-white/[0.025]">
          <div className="flex flex-wrap items-center gap-3 px-3 py-3 sm:px-4">
            <div className="flex items-center gap-2 border-r border-white/10 pr-4">
              <CalendarDays size={15} className="text-[#ff432e]" />
              <span className="text-[9px] font-black tracking-[2px]">
                GRAND PRIX EVENTS
              </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2">
              {EVENTS.map((event) => (
                <div
                  key={event.name}
                  className="flex items-center gap-2"
                >
                  <span className="text-[9px] font-black text-[#ff432e]">
                    {event.date}
                  </span>
                  <span className="text-[9px] font-bold tracking-[0.5px] text-white/65">
                    {event.name}
                  </span>
                  <span className="flex items-center gap-1 text-[8px] text-white/35">
                    <Clock3 size={10} />
                    {event.time}
                  </span>
                </div>
              ))}
            </div>

            <span className="hidden text-[8px] font-black tracking-[2px] text-white/25 xl:block">
              SCHEDULED COMPETITIONS
            </span>
          </div>
        </section>

        <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          <div className="flex flex-wrap items-center gap-4 text-[8px] font-bold tracking-[1px] text-white/35">
            <span className="flex items-center gap-2">
              <kbd className="rounded border border-white/20 px-2 py-1 text-white/65">
                ENTER
              </kbd>
              SELECT
            </span>
            <span className="flex items-center gap-2">
              <kbd className="rounded border border-white/20 px-2 py-1 text-white/65">
                ARROWS
              </kbd>
              NAVIGATE
            </span>
            <span className="flex items-center gap-2">
              <kbd className="rounded border border-white/20 px-2 py-1 text-white/65">
                ESC
              </kbd>
              BACK
            </span>
          </div>

          <div className="flex items-center gap-2 text-[8px] font-black tracking-[2px] text-white/25">
            <Shield size={12} />
            PROJECT OVERDRIVE © 2026
          </div>
        </footer>
      </div>

      <AnimatePresence>
        {detailsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/90 p-3 backdrop-blur-md sm:p-6"
            onClick={() => setDetailsOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              onClick={(event) => event.stopPropagation()}
              className="relative my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#101013] shadow-2xl"
            >
              <div className="relative min-h-[280px] overflow-hidden p-5 sm:min-h-[330px] sm:p-8">
                {!imageFailed && (
                  <img
                    src={activeMode.image}
                    alt=""
                    onError={() => setImageFailed(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}

                <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/75 to-black/30" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />

                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black tracking-[3px] text-[#ff432e]">
                      OVERDRIVE MODE / {activeMode.number}
                    </span>

                    <button
                      onClick={() => setDetailsOpen(false)}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-white/20 transition hover:border-[#ff432e] hover:bg-[#ff432e]"
                      aria-label="Close mode details"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mt-14 sm:mt-16">
                    <div className="flex items-center gap-3">
                      <StatusIndicator status={activeMode.status} />
                      <span className="text-[9px] font-black tracking-[2px] text-white/45">
                        {activeMode.category}
                      </span>
                    </div>

                    <h2 className="mt-3 max-w-2xl text-4xl font-black italic leading-[0.9] tracking-tight sm:text-6xl">
                      {activeMode.name}
                    </h2>

                    <p className="mt-4 max-w-xl text-xs leading-6 text-white/65 sm:text-sm">
                      {activeMode.description}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-7">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {activeMode.features.map((feature, index) => {
                    const FeatureIcon = [
                      Crown,
                      Users,
                      Globe2,
                      Trophy,
                    ][index];

                    return (
                      <div
                        key={feature}
                        className="rounded-lg border border-white/10 bg-white/[0.025] p-3"
                      >
                        <FeatureIcon
                          size={18}
                          className="mb-3 text-[#ff432e]"
                        />
                        <p className="text-[10px] font-bold leading-4 text-white/75">
                          {feature}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {activeMode.id === "grand-prix" && (
                  <p className="mt-4 rounded-r-lg border-l-2 border-[#ff432e] bg-[#ff432e]/[0.06] px-3 py-2 text-[10px] leading-5 text-white/60">
                    Grand Prix events are scheduled and managed by the
                    game organiser and authorised organisers.
                  </p>
                )}

                {activeMode.id === "lan-multiplayer" && (
                  <p className="mt-4 rounded-r-lg border-l-2 border-cyan-400 bg-cyan-400/[0.06] px-3 py-2 text-[10px] leading-5 text-white/60">
                    Connect to the host's Wi-Fi or mobile hotspot.
                    A local game server will coordinate the race.
                    Internet matchmaking is not required.
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                  <div>
                    <p className="text-[8px] font-black tracking-[2px] text-white/35">
                      RACE ENVIRONMENT
                    </p>
                    <p className="mt-1 text-xs font-bold text-white/80">
                      {activeMode.location}
                    </p>
                  </div>

                  <button
                    onClick={confirmSelection}
                    className="group flex items-center gap-3 rounded-lg bg-[#ff432e] px-5 py-4 text-[9px] font-black tracking-[1.5px] text-white transition hover:bg-[#ff5946] sm:px-6"
                  >
                    SELECT MODE & RETURN TO LOBBY
                    <ArrowRight
                      size={16}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
