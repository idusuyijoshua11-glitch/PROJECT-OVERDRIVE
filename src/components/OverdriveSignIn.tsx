
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Mail,
  Radio,
  ShieldCheck,
  User,
  Zap,
} from "lucide-react";
import { supabase } from "../lib/supabase";

export type PlayerProfile = {
  id: string;
  email: string;
  username: string;
  level: number;
  cash: number;
  equippedCarId: string;
  paintId: string;
  bpExp?: number;
  passTier?: "FREE" | "PREMIUM" | "PREMIUM_PLUS";
  crates?: number;
};

const cut = (n = 12) =>
  `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

export default function OverdriveSignIn({
  onAuthenticated,
}: {
  onAuthenticated: (profile: PlayerProfile) => void;
}) {
  const [step, setStep] = useState<"EMAIL" | "CODE">("EMAIL");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verificationInProgress = useRef(false);

  const handleSendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          data: username.trim()
            ? { username: username.trim() }
            : {},
        },
      });

      if (authError) throw authError;

      setEmail(cleanEmail);
      setCode("");
      setStep("CODE");
    } catch (err) {
      console.error("OVERDRIVE OTP SEND ERROR:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Could not send verification code."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (token: string) => {
    if (verificationInProgress.current) return;

    const cleanToken = token.replace(/\D/g, "").slice(0, 6);

    if (cleanToken.length !== 6) {
      setError("Enter the complete six-digit access code.");
      return;
    }

    verificationInProgress.current = true;
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      const { data: authData, error: authError } =
        await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanToken,
          type: "email",
        });

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Authentication succeeded without a user.");
      }

      const { data: existingPlayer, error: profileError } =
        await supabase
          .from("player_profiles")
          .select("*")
          .eq("id", authData.user.id)
          .maybeSingle();

      if (profileError) {
        console.error("PLAYER PROFILE LOAD ERROR:", profileError);
        throw profileError;
      }

      let player = existingPlayer;

      if (!player) {
        const newUsername =
          username.trim() ||
          authData.user.user_metadata?.username ||
          authData.user.email?.split("@")[0] ||
          "NewDriver";

        const { data: createdPlayer, error: createError } =
          await supabase
            .from("player_profiles")
            .insert({
              id: authData.user.id,
              username: newUsername,
              level: 1,
              cash: 500,
              equipped_car_id: "c1",
              paint_id: "default",
              bp_exp: 0,
              pass_tier: "FREE",
              crates: 0,
            })
            .select("*")
            .single();

        if (createError) {
          console.error("PLAYER PROFILE CREATION ERROR:", createError);
          throw createError;
        }

        player = createdPlayer;
      }

      const loadedProfile: PlayerProfile = {
        id: authData.user.id,
        email: authData.user.email || cleanEmail,
        username: player.username || "NewDriver",
        level: Number(player.level ?? 1),
        cash: Number(player.cash ?? 500),
        equippedCarId: player.equipped_car_id ?? "c1",
        paintId:
          player.paint_id === "default"
            ? ""
            : player.paint_id ?? "",
        bpExp: Number(player.bp_exp ?? 0),
        passTier: player.pass_tier ?? "FREE",
        crates: Number(player.crates ?? 0),
      };

      onAuthenticated(loadedProfile);
    } catch (err) {
      console.error("OVERDRIVE OTP VERIFICATION ERROR:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Verification failed."
      );
    } finally {
      verificationInProgress.current = false;
      setLoading(false);
    }
  };

  const handleCodeChange = (rawValue: string) => {
    const value = rawValue.replace(/\D/g, "").slice(0, 6);
    setCode(value);
    setError(null);
  };

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#070709] font-['Rajdhani',_'Arial_Narrow',_sans-serif] text-white selection:bg-red-500 selection:text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_12%_78%,rgba(190,20,35,0.22),transparent_38%),radial-gradient(ellipse_at_85%_12%,rgba(115,18,28,0.18),transparent_32%)]" />

      <div className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:64px_64px]" />

      <div className="pointer-events-none absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full border border-red-500/10" />

      <div className="pointer-events-none absolute -left-24 top-[38%] h-[390px] w-[390px] rounded-full border border-red-500/10" />

      <header className="relative z-10 flex items-center justify-between border-b border-white/[0.07] px-6 py-5 sm:px-10 lg:px-14">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center bg-[#e32636] text-lg font-black italic"
            style={{ clipPath: cut(7) }}
          >
            O
          </div>

          <div>
            <div className="text-sm font-black tracking-[0.28em]">
              OVERDRIVE
            </div>

            <div className="text-[9px] font-bold tracking-[0.32em] text-white/35">
              MOTORSPORT NETWORK
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-2 text-[10px] font-bold tracking-[0.2em] text-white/40 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 shadow-[0_0_12px_#ef3340]" />
          DRIVER GATEWAY
          <span className="text-white/20">/</span>
          01
        </div>
      </header>

      <div className="relative z-10 mx-auto grid min-h-[calc(100vh-81px)] w-full max-w-[1440px] items-center gap-12 px-6 py-10 sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-14 lg:py-14">
        <section className="relative hidden min-h-[590px] flex-col justify-between overflow-hidden lg:flex">
          <div className="relative z-10 pt-8">
            <div className="mb-6 flex items-center gap-3 text-[10px] font-black tracking-[0.35em] text-red-400">
              <span className="h-px w-10 bg-red-500" />
              THE CITY NEVER SLEEPS
            </div>

            <h1 className="max-w-2xl text-[clamp(4rem,7vw,7.6rem)] font-black uppercase italic leading-[0.78] tracking-[-0.065em]">
              OWN
              <br />
              THE <span className="text-[#ed2939]">NIGHT.</span>
            </h1>

            <p className="mt-8 max-w-md text-sm font-medium leading-7 tracking-wide text-white/45">
              Your garage. Your reputation. Your streets. Sign in to pick up where your next race begins.
            </p>
          </div>

          <div className="relative my-8 flex flex-1 items-center">
            <div className="absolute left-0 right-0 top-1/2 h-px -rotate-[9deg] bg-gradient-to-r from-transparent via-red-500/50 to-transparent" />

            <div className="absolute left-10 right-0 top-[54%] h-px -rotate-[9deg] bg-gradient-to-r from-transparent via-white/10 to-transparent" />

            <div className="relative ml-4 w-full -rotate-[7deg]">
              <div className="absolute -inset-8 bg-red-600/10 blur-3xl" />

              <div className="relative border-y border-white/10 py-5">
                <div className="flex items-center justify-between text-[9px] font-black tracking-[0.35em] text-white/30">
                  <span>PERFORMANCE DIVISION</span>
                  <span>OD / 001</span>
                </div>

                <div className="mt-3 flex items-end gap-4">
                  <span className="text-7xl font-black italic leading-none tracking-tighter text-white/10">
                    OD
                  </span>

                  <div className="pb-1">
                    <div className="text-2xl font-black italic tracking-widest text-white/80">
                      NO LIMITS
                    </div>

                    <div className="mt-1 text-[9px] font-bold tracking-[0.4em] text-red-400">
                      BUILT FOR THE UNFORGIVING
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.2em] text-white/35">
              <Radio size={13} className="text-red-500" />
              NETWORK STATUS
              <span className="text-white/75">READY</span>
            </div>

            <div className="text-[10px] font-bold tracking-[0.2em] text-white/25">
              LAGOS · NIGERIA
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[510px] lg:ml-auto">
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="relative overflow-hidden border border-white/[0.11] bg-[#101012]/90 shadow-[0_30px_100px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
            style={{ clipPath: cut(18) }}
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-[#ed2939] to-transparent" />

            <div className="p-6 sm:p-9 md:p-11">
              <div className="mb-8 flex items-start justify-between">
                <div>
                  <div className="mb-3 inline-flex items-center gap-2 border border-red-500/25 bg-red-500/[0.08] px-2.5 py-1 text-[9px] font-black tracking-[0.25em] text-red-400">
                    <ShieldCheck size={12} />
                    SECURE DRIVER ACCESS
                  </div>

                  <h2 className="text-3xl font-black uppercase italic tracking-tight sm:text-4xl">
                    {step === "EMAIL" ? "ENTER THE GRID" : "VERIFY DRIVER"}
                  </h2>

                  <p className="mt-2 max-w-xs text-xs leading-5 text-white/40">
                    {step === "EMAIL"
                      ? "Access your saved garage, driver profile and progression."
                      : `A six-digit access code has been sent to ${email}.`}
                  </p>
                </div>

                <div className="hidden h-12 w-12 items-center justify-center border border-white/10 bg-white/[0.03] text-red-500 sm:flex">
                  <Zap size={22} />
                </div>
              </div>

              <AnimatePresence mode="wait">
                {step === "EMAIL" ? (
                  <motion.form
                    key="email-form"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSendCode}
                    className="space-y-5"
                  >
                    <div>
                      <label className="mb-2 block text-[10px] font-black tracking-[0.22em] text-white/55">
                        EMAIL ADDRESS
                      </label>

                      <div className="group flex items-center gap-3 border border-white/10 bg-white/[0.035] px-4 transition-colors focus-within:border-red-500/70 focus-within:bg-red-500/[0.035]">
                        <Mail size={16} className="shrink-0 text-white/35 transition-colors group-focus-within:text-red-400" />

                        <input
                          type="email"
                          required
                          disabled={loading}
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="racer@overdrive.gg"
                          className="h-14 w-full bg-transparent text-sm font-bold tracking-wide text-white outline-none placeholder:text-white/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-2 block text-[10px] font-black tracking-[0.22em] text-white/55">
                        DRIVER TAG
                        <span className="text-white/25"> / OPTIONAL FOR NEW ACCOUNTS</span>
                      </label>

                      <div className="group flex items-center gap-3 border border-white/10 bg-white/[0.035] px-4 transition-colors focus-within:border-red-500/70 focus-within:bg-red-500/[0.035]">
                        <User size={16} className="shrink-0 text-white/35 transition-colors group-focus-within:text-red-400" />

                        <input
                          type="text"
                          maxLength={18}
                          disabled={loading}
                          autoComplete="nickname"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="NightShift_NG"
                          className="h-14 w-full bg-transparent text-sm font-bold tracking-wide text-white outline-none placeholder:text-white/20"
                        />
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="border border-red-500/25 bg-red-500/[0.08] px-3 py-2.5 text-xs font-semibold text-red-300"
                      >
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="group relative mt-2 flex h-14 w-full items-center justify-between overflow-hidden bg-[#e32636] px-5 text-left text-xs font-black tracking-[0.2em] text-white transition-all hover:bg-[#ff3445] disabled:cursor-not-allowed disabled:opacity-50"
                      style={{ clipPath: cut(9) }}
                    >
                      <span className="absolute inset-0 translate-x-[-110%] bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-[110%]" />

                      <span className="relative">
                        {loading ? "CONTACTING THE GRID..." : "SEND ACCESS CODE"}
                      </span>

                      <span className="relative flex h-8 w-8 items-center justify-center bg-black/15 transition-transform group-hover:translate-x-1">
                        <ArrowRight size={17} />
                      </span>
                    </button>

                    <div className="flex items-center justify-center gap-2 pt-1 text-[9px] font-bold tracking-[0.17em] text-white/25">
                      <ShieldCheck size={12} />
                      YOUR ACCOUNT. YOUR PROGRESSION. SECURED.
                    </div>
                  </motion.form>
                ) : (
                  <motion.form
                    key="code-form"
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleVerifyCode(code);
                    }}
                    className="space-y-5"
                  >
                    <div>
                      <label className="mb-2 block text-[10px] font-black tracking-[0.22em] text-white/55">
                        SIX-DIGIT ACCESS CODE
                      </label>

                      <div className="flex items-center gap-3 border border-white/10 bg-white/[0.035] px-4 focus-within:border-red-500/70">
                        <KeyRound size={17} className="shrink-0 text-red-400" />

                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          disabled={loading}
                          autoFocus
                          value={code}
                          onChange={(e) => handleCodeChange(e.target.value)}
                          placeholder="000000"
                          className="h-16 w-full bg-transparent text-center text-2xl font-black tracking-[0.55em] text-white outline-none placeholder:text-white/20"
                        />
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="border border-red-500/25 bg-red-500/[0.08] px-3 py-2.5 text-xs font-semibold text-red-300"
                      >
                        {error}
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-2 py-2 text-[10px] font-black tracking-[0.2em] text-red-400">
                      {loading ? (
                        <>
                          <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                          VERIFYING DRIVER IDENTITY
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={13} />
                          ENTER CODE TO ACCESS YOUR GARAGE
                        </>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={loading || code.length !== 6}
                      className="flex h-14 w-full items-center justify-between bg-[#e32636] px-5 text-xs font-black tracking-[0.2em] transition-colors hover:bg-[#ff3445] disabled:opacity-40"
                      style={{ clipPath: cut(9) }}
                    >
                      <span>
                        {loading ? "VERIFYING..." : "VERIFY & ENTER GRID"}
                      </span>
                      <ArrowRight size={17} />
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setStep("EMAIL");
                        setCode("");
                        setError(null);
                      }}
                      className="mx-auto flex items-center gap-2 py-2 text-[10px] font-black tracking-[0.18em] text-white/40 transition-colors hover:text-white disabled:opacity-40"
                    >
                      <ArrowLeft size={13} />
                      CHANGE EMAIL ADDRESS
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.07] bg-black/20 px-6 py-4 text-[9px] font-bold tracking-[0.18em] text-white/25 sm:px-9 md:px-11">
              <span>OVERDRIVE ACCESS SYSTEM</span>
              <span>
                EST. 2026 <span className="mx-1 text-red-500">/</span> BUILD 001
              </span>
            </div>
          </motion.div>

          <div className="mt-5 flex items-center justify-center gap-2 text-[9px] font-bold tracking-[0.2em] text-white/25">
            <ChevronRight size={12} className="text-red-500" />
            THE STREETS ARE WAITING
          </div>
        </section>
      </div>
    </main>
  );
}
