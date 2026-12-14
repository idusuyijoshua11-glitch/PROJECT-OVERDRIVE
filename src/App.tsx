import { useEffect, useRef, useState } from "react";
import { GameIntro } from "./intro/GameIntro";
import OverdriveSignIn, {
  type PlayerProfile,
} from "./components/OverdriveSignIn";
import OverdriveLobby from "./components/OverdriveLobby";
import OverdriveGarage, { PAINTS } from "./components/OverdriveGarage";
import OverdrivePass from "./components/OverdrivePass";
import OverdriveVault from "./components/OverdriveVault";
import OverdriveModeHub from "./components/OverdriveModeHub";
import TrainingGrounds from "./offline/TrainingGrounds";
import LANMenu from "./lan-multiplayer/LANMenu";
import StreetDuel from "./online/overdrive-street-duel-integration-v2/src/online/street-duel/StreetDuel";
import { supabase } from "./lib/supabase";

const PROFILE_STORAGE_KEY = "overdrive_active_profile_v1";

// Street Duel race server (server/street-duel). Set VITE_DUEL_SERVER_URL in .env for production.
const DUEL_SERVER_URL =
  import.meta.env.VITE_DUEL_SERVER_URL ?? "http://localhost:8787";

type AppScreen =
  | "LOBBY"
  | "GARAGE"
  | "PASS"
  | "VAULT"
  | "MODES"
  | "LAN"
  | "STREET_DUEL";

type ModeStatus = "OFFLINE" | "ONLINE" | "LAN";

type SelectedMode = {
  id: string;
  name: string;
  status: ModeStatus;
};

const isStreetDuelMode = (mode: SelectedMode | null) => {
  if (!mode) return false;
  const id = mode.id.toLowerCase().replace(/[^a-z]/g, "");
  const name = mode.name.toUpperCase().replace(/\s+/g, " ");
  return id.includes("streetduel") || name.includes("STREET DUEL");
};

type RaceEntry = {
  mode: SelectedMode;
  type: "TRAINING" | "MATCHMAKING";
};

const createPlayerProfile = (
  user: { id: string; email?: string },
  player: {
    username: string | null;
    level: number | null;
    cash: number | string | null;
    equipped_car_id: string | null;
    paint_id: string | null;
    bp_exp: number | null;
    pass_tier: "FREE" | "PREMIUM" | "PREMIUM_PLUS" | null;
    crates: number | null;
  }
): PlayerProfile => ({
  id: user.id,
  email: user.email || "",
  username: player.username || "NewDriver",
  level: Number(player.level ?? 1),
  cash: Number(player.cash ?? 500),
  equippedCarId: player.equipped_car_id ?? "c1",
  paintId: player.paint_id === "default" ? "" : player.paint_id ?? "",
  bpExp: Number(player.bp_exp ?? 0),
  passTier: player.pass_tier ?? "FREE",
  crates: Number(player.crates ?? 0),
});

export default function App() {
  const [introDone, setIntroDone] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  const [screen, setScreen] = useState<AppScreen>("LOBBY");
  const [cash, setCash] = useState(125400);
  const [equippedCarId, setEquippedCarId] = useState("c1");
  const [paintId, setPaintId] = useState(PAINTS[0].id);

  const [selectedMode, setSelectedMode] = useState<SelectedMode | null>(null);
  const [raceEntry, setRaceEntry] = useState<RaceEntry | null>(null);

  const hydratedRef = useRef(false);

  const handleAuthenticated = (loaded: PlayerProfile) => {
    hydratedRef.current = false;

    setProfile(loaded);
    setCash(loaded.cash);
    setEquippedCarId(loaded.equippedCarId);
    setPaintId(loaded.paintId || PAINTS[0].id);
    setScreen("LOBBY");

    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify(loaded)
      );
    } catch {
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const { error } = await supabase.auth.signOut({
        scope: "local",
      });

      if (error) {
        console.error("LOGOUT ERROR:", error);
        return;
      }

      hydratedRef.current = false;
      setProfile(null);
      setSelectedMode(null);
      setRaceEntry(null);
      setScreen("LOBBY");

      try {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      } catch {
      }
    } catch (error) {
      console.error("LOGOUT ERROR:", error);
    } finally {
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!session?.user) return;

        const { data: existingPlayer, error: profileError } =
          await supabase
            .from("player_profiles")
            .select("*")
            .eq("id", session.user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        let player = existingPlayer;

        if (!player) {
          const newUsername =
            session.user.user_metadata?.username ||
            session.user.email?.split("@")[0] ||
            "NewDriver";

          const { data: createdPlayer, error: createError } =
            await supabase
              .from("player_profiles")
              .insert({
                id: session.user.id,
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

          if (createError) throw createError;

          player = createdPlayer;
        }

        if (cancelled || !player) return;

        const loadedProfile = createPlayerProfile(
          {
            id: session.user.id,
            email: session.user.email || "",
          },
          player
        );

        handleAuthenticated(loadedProfile);
      } catch (error) {
        if (!cancelled) {
          console.error("SESSION RESTORATION ERROR:", error);
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false);
        }
      }
    };

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        hydratedRef.current = false;
        setProfile(null);
        setCash(125400);
        setEquippedCarId("c1");
        setPaintId(PAINTS[0].id);
        setSelectedMode(null);
        setRaceEntry(null);
        setScreen("LOBBY");

        try {
          localStorage.removeItem(PROFILE_STORAGE_KEY);
        } catch {
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!profile) return;

    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }

    const updatedProfile: PlayerProfile = {
      ...profile,
      cash,
      equippedCarId,
      paintId,
    };

    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify(updatedProfile)
      );
    } catch {
    }

    const timer = window.setTimeout(async () => {
      const { error } = await supabase
        .from("player_profiles")
        .update({
          cash,
          equipped_car_id: equippedCarId,
          paint_id: paintId || "default",
        })
        .eq("id", profile.id);

      if (error) {
        console.error("COULD NOT SAVE PLAYER PROFILE:", error);
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [profile, cash, equippedCarId, paintId]);

  const handleRace = () => {
    if (!selectedMode) return;

    if (isStreetDuelMode(selectedMode)) {
      setScreen("STREET_DUEL");
      return;
    }

    setRaceEntry({
      mode: selectedMode,
      type:
        selectedMode.status === "OFFLINE"
          ? "TRAINING"
          : "MATCHMAKING",
    });
  };

  if (!introDone) {
    return (
      <GameIntro
        redmagicLogo="redmagic-logo.jfif"
        introVideo="/intro.mp4"
        overdriveLogo="overdrive-logo.png"
        assets={["/models/hypercar.glb"]}
        onComplete={() => setIntroDone(true)}
      />
    );
  }

  if (profileLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#060608] font-['Rajdhani',_system-ui,_sans-serif] text-amber-400">
        <div className="text-center">
          <div className="mb-3 text-2xl font-black italic tracking-[0.25em]">
            PROJECT OVERDRIVE
          </div>
          <div className="animate-pulse text-xs font-bold tracking-[0.3em]">
            RESTORING DRIVER SESSION...
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <OverdriveSignIn onAuthenticated={handleAuthenticated} />
    );
  }

  if (raceEntry?.type === "TRAINING") {
    return (
      <main className="relative h-screen w-screen overflow-hidden bg-[#060608]">
        <TrainingGrounds />

        <button
          type="button"
          onClick={() => setRaceEntry(null)}
          className="fixed left-5 top-5 z-[1000] border border-red-500/60 bg-black/85 px-5 py-3 text-[11px] font-black tracking-[0.2em] text-red-400 shadow-lg shadow-black/40 transition hover:border-red-400 hover:bg-red-950 hover:text-white"
        >
          RETURN TO LOBBY
        </button>
      </main>
    );
  }

  if (raceEntry?.type === "MATCHMAKING") {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#060608] px-5 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(190,20,35,0.18),transparent_60%)]" />

        <div className="relative w-full max-w-xl border border-white/10 bg-zinc-950/90 p-8 text-center sm:p-12">
          <div className="mb-5 text-xs font-black tracking-[0.3em] text-red-500">
            PROJECT OVERDRIVE
          </div>

          <div className="text-4xl font-black italic tracking-tight sm:text-5xl">
            MATCHMAKING
          </div>

          <div className="mt-3 text-sm font-bold tracking-widest text-amber-400">
            {raceEntry.mode.name}
          </div>

          <div className="mx-auto my-8 h-px w-full bg-white/10" />

          <div className="text-sm font-bold tracking-wider text-white/80">
            ONLINE COMPETITION SELECTED
          </div>

          <p className="mt-3 text-xs leading-6 text-zinc-500">
            The matchmaking entry is ready for the online multiplayer service to be connected.
          </p>

          <button
            onClick={() => setRaceEntry(null)}
            className="mt-8 w-full bg-red-600 px-6 py-4 text-xs font-black tracking-[0.2em] transition hover:bg-red-500"
          >
            RETURN TO LOBBY
          </button>
        </div>
      </main>
    );
  }

  if (screen === "STREET_DUEL") {
    return (
      <main className="h-screen w-screen overflow-y-auto bg-[#060608]">
        <StreetDuel
          supabase={supabase}
          serverUrl={DUEL_SERVER_URL}
          onExit={() => setScreen("LOBBY")}
          onWalletChange={(wallet) => setCash(wallet.cash)}
        />
      </main>
    );
  }

  if (screen === "LAN") {
    return (
      <LANMenu
        onBack={() => setScreen("LOBBY")}
      />
    );
  }

  if (screen === "MODES") {
    return (
      <>
        <OverdriveModeHub
          onBackToLobby={() => setScreen("LOBBY")}
          onSelectMode={(mode) => {
            setSelectedMode(mode);

            if (mode.status === "LAN") {
              setScreen("LAN");
              return;
            }

            setScreen("LOBBY");
          }}
        />

        <button
          type="button"
          onClick={() => setScreen("LAN")}
          className="fixed bottom-5 right-5 z-[100] flex items-center gap-2 border border-cyan-400/50 bg-black/90 px-5 py-3 text-[10px] font-black tracking-[2px] text-cyan-400 shadow-lg transition hover:bg-cyan-500 hover:text-black"
        >
          <span>LAN MULTIPLAYER</span>
        </button>
      </>
    );
  }

  if (screen === "GARAGE") {
    return (
      <OverdriveGarage
        cash={cash}
        setCash={setCash}
        equippedCarId={equippedCarId}
        setEquippedCarId={setEquippedCarId}
        paintId={paintId}
        setPaintId={setPaintId}
        onBackToLobby={() => setScreen("LOBBY")}
      />
    );
  }

  if (screen === "PASS") {
    return (
      <OverdrivePass
        cash={cash}
        setCash={setCash}
        onBackToLobby={() => setScreen("LOBBY")}
      />
    );
  }

  if (screen === "VAULT") {
    return (
      <OverdriveVault
        cash={cash}
        setCash={setCash}
        onBackToLobby={() => setScreen("LOBBY")}
      />
    );
  }

  return (
    <div className="relative min-h-screen">
      <OverdriveLobby
        username={profile.username}
        level={profile.level}
        activeTab="LOBBY"
        onSelectTab={setScreen}
        cash={cash}
        equippedCarId={equippedCarId}
        paintId={paintId}
        selectedMode={selectedMode?.name ?? "SELECT MODE"}
        onOpenModes={() => setScreen("MODES")}
        onRace={handleRace}
      />

      <button
        type="button"
        onClick={() => setScreen("STREET_DUEL")}
        className="fixed bottom-[4.25rem] left-5 z-[1000] border border-amber-400/60 bg-black/90 px-5 py-3 text-[10px] font-black tracking-[2px] text-amber-400 shadow-lg transition hover:bg-amber-400 hover:text-black"
      >
        STREET DUEL
      </button>

      <button
        type="button"
        onClick={() => setScreen("LAN")}
        className="fixed bottom-5 left-5 z-[1000] border border-cyan-400/50 bg-black/90 px-5 py-3 text-[10px] font-black tracking-[2px] text-cyan-400 shadow-lg transition hover:bg-cyan-500 hover:text-black"
      >
        LAN MULTIPLAYER
      </button>

      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="fixed right-5 top-5 z-[1000] border border-red-500/50 bg-black/85 px-4 py-3 text-[11px] font-black tracking-[0.2em] text-red-400 shadow-lg shadow-black/40 transition hover:border-red-400 hover:bg-red-950 hover:text-white disabled:cursor-wait disabled:opacity-50"
      >
        {loggingOut ? "SIGNING OUT..." : "SIGN OUT"}
      </button>
      <StreetDuel
  supabase={supabase}
  serverUrl={import.meta.env.VITE_DUEL_SERVER_URL}
  onExit={() => setScreen('LOBBY')}
/>
    </div>
  );
}