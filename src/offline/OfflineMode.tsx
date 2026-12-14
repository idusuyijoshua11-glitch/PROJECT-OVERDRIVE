
import { ArrowLeft, Gauge, Map, Trophy, Zap } from "lucide-react";
import TrainingGrounds from "./TrainingGrounds";

type OfflineModeProps = {
  onBack?: () => void;
};

export default function OfflineMode({ onBack }: OfflineModeProps) {
  return (
    <main className="relative flex h-screen w-full flex-col overflow-hidden bg-[#080b10] p-5 text-white">
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="rounded-lg border border-white/10 bg-white/5 p-2 transition hover:bg-white/10"
          >
            <ArrowLeft size={19} />
          </button>
          <div>
            <p className="text-[10px] font-bold tracking-[0.4em] text-red-500">
              PROJECT OVERDRIVE
            </p>
            <h1 className="text-xl font-black tracking-wider">OFFLINE TRAINING</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-green-500/20 bg-green-500/10 px-4 py-2 text-[10px] font-bold tracking-widest text-green-400">
          <span className="h-2 w-2 rounded-full bg-green-400" />
          LOCAL SESSION
        </div>
      </header>

      <section className="relative z-10 flex flex-wrap items-center justify-between gap-4 py-5">
        <div>
          <p className="text-xs font-bold tracking-[0.3em] text-white/40">
            DRIVER DEVELOPMENT
          </p>
          <h2 className="mt-1 text-3xl font-black uppercase tracking-tight">
            Training Grounds
          </h2>
          <p className="mt-1 text-sm text-white/45">
            Master your machine. Prepare for the streets.
          </p>
        </div>

        <div className="flex gap-3">
          {[
            { icon: Gauge, label: "DRIVING" },
            { icon: Map, label: "CIRCUIT" },
            { icon: Trophy, label: "PRACTICE" },
            { icon: Zap, label: "OFFLINE" },
          ].map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[9px] font-bold tracking-widest text-white/60 sm:flex"
            >
              <Icon size={14} className="text-red-400" />
              {label}
            </div>
          ))}
        </div>
      </section>

      <section className="relative min-h-0 flex-1">
        <TrainingGrounds />
      </section>

      <footer className="flex items-center justify-between pt-4 text-[9px] font-bold tracking-[0.2em] text-white/30">
        <span>OVERDRIVE MOTORSPORTS DIVISION</span>
        <span>TRAINING FACILITY / SECTOR 01</span>
      </footer>
    </main>
  );
}
