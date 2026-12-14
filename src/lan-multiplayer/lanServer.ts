/**
 * lanServer.ts
 * Client-side link to the LAN server (server.cjs).
 *
 * One hook, `useLanRoom`, owns the WebSocket and gives every screen
 * (LANHost, LANJoin, LANLobby, LANRaceScene) the same live room state
 * plus the actions they can send.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/* Shared types                                                        */
/* ------------------------------------------------------------------ */

export type TimeOfDay = "day" | "night" | "sunset";
export type TrackEnvironment = "f1-track" | "normal-road";
export type RoomStatus = "waiting" | "countdown" | "racing";

export type LobbyPos = { x: number; z: number; yaw: number };

export type Player = {
  id: string;
  name: string;
  connected: boolean;
  ready?: boolean;
  color?: string;
  /** garage car id (lanCars.ts) */
  car?: string;
  pos?: LobbyPos;
};

export type RoomSettings = {
  world: string;
  timeOfDay: TimeOfDay;
  trackEnvironment: TrackEnvironment;
  laps?: number;
};

export type RaceFlags = { red: boolean; yellow: number[] };

export type FlagEvent = {
  kind: "yellow" | "green" | "red";
  text: string;
  sector?: number;
  at: number;
};

export type Room = {
  roomCode: string;
  players: Player[];
  maxPlayers: number;
  hostId?: string;
  settings: RoomSettings;
  status?: RoomStatus;
  startAt?: number | null;
  /** countdown was started by everyone pressing READY */
  autoStart?: boolean;
};

export type Session = {
  roomCode: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  world: string;
  timeOfDay: TimeOfDay;
  trackEnvironment: TrackEnvironment;
  laps?: number;
  status: RoomStatus;
  acceptingPlayers: boolean;
};

export type ChatMessage = {
  id: string;
  playerId: string | null;
  playerName: string;
  color?: string;
  system?: boolean;
  text: string;
  sentAt: number;
};

export type VehicleState = {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steering: number;
  nitro: boolean;
  lap?: number;
  progress?: number;
  finished?: boolean;
  /** in the pit lane */
  pit?: boolean;
  /** tyre compound: Soft / Medium / Hard */
  tyre?: "S" | "M" | "H";
  updatedAt?: number;
};

export type RaceResult = {
  place: number;
  playerId: string;
  name: string;
  color?: string;
  timeMs: number | null;
  bestLapMs: number | null;
  lap?: number;
  pits?: number;
  penaltyMs?: number;
};

export type RemoteVehicle = { playerId: string; state: VehicleState };

export type LANRaceData = {
  roomCode: string;
  world: string;
  timeOfDay: TimeOfDay;
  trackEnvironment: TrackEnvironment;
  startedAt: number;
  /** local-clock time the start lights go out */
  goAt?: number;
  laps?: number;
  flags?: RaceFlags;
  players: { id: string; name: string; color?: string; car?: string }[];
};

export type ConnectionStatus =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "CONNECTION FAILED";

export type MessageTone = "info" | "success" | "error";

export type EmoteId = "wave" | "fire" | "laugh" | "flag" | "cool" | "gg";

export type ActiveEmote = { emote: EmoteId; at: number };

export type HostSettings = {
  timeOfDay: TimeOfDay;
  trackEnvironment: TrackEnvironment;
  maxPlayers: number;
  laps: number;
};

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const LAN_PORT = 3002;
export const ROOM_CODE_LENGTH = 6;
export const NAME_MAX_LENGTH = 18;
export const CHAT_MAX_LENGTH = 300;
export const PLAYER_CAPACITIES = [2, 4, 6, 8, 10, 12, 16, 20, 24, 32] as const;
export const START_DELAYS = [0, 10, 60, 180, 300] as const;
export const LAP_OPTIONS = [3, 5, 6, 8, 10] as const;
export const DEFAULT_LAPS = 5;
export const PLAYER_COLORS = [
  "#ff2a2a", "#2a8cff", "#39ff9a", "#ffb02e", "#b84dff",
  "#ff4fd1", "#00e5ff", "#f3f3f3", "#ff7a1a", "#c6ff2e",
] as const;
export const LOBBY_BOUNDS = { x: 13, z: 8.5 };

export const EMOTES: { id: EmoteId; icon: string; label: string }[] = [
  { id: "wave", icon: "👋", label: "Wave" },
  { id: "fire", icon: "🔥", label: "Fire" },
  { id: "laugh", icon: "😂", label: "Laugh" },
  { id: "flag", icon: "🏁", label: "Race" },
  { id: "cool", icon: "😎", label: "Cool" },
  { id: "gg", icon: "🤝", label: "GG" },
];

const REQUEST_TIMEOUT_MS = 6000;
const CONNECT_TIMEOUT_MS = 8000;
const MAX_RECONNECT_ATTEMPTS = 6;
const KEEPALIVE_MS = 15000;
const RESUME_WINDOW_MS = 18000;
const NAME_STORAGE_KEY = "overdrive.lan.playerName";
/** server.cjs must be at least this version (it prints it on start-up). */
export const REQUIRED_SERVER_VERSION = 5;
const OLD_SERVER_MESSAGE =
  "Your LAN server is an OLD version, so READY, laps and auto-start won't work. " +
  "Stop it (Ctrl+C) and start the new server.cjs again.";
const SESSION_STORAGE_KEY = "overdrive.lan.session";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const sanitizeCode = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ROOM_CODE_LENGTH);

export const sanitizeName = (value: string) =>
  value.replace(/\s+/g, " ").slice(0, NAME_MAX_LENGTH);

export function loadStoredName() {
  try {
    return localStorage.getItem(NAME_STORAGE_KEY) || "Driver";
  } catch {
    return "Driver";
  }
}

export function storeName(name: string) {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, name);
  } catch {
    /* storage unavailable */
  }
}

export function buildInviteUrl(code: string) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("lan", code);
  return url.toString();
}

export function getServerAddresses(port = LAN_PORT) {
  const host = window.location.hostname || "localhost";
  return {
    host,
    port,
    http: `${window.location.protocol === "https:" ? "https" : "http"}://${host}:${port}`,
    ws: `${window.location.protocol === "https:" ? "wss" : "ws"}://${host}:${port}/lan`,
  };
}

type StoredSession = { code: string; token: string; savedAt: number };

function readStoredSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.code !== "string" || typeof parsed?.token !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null) {
  try {
    if (session) sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

const isFiniteVehicle = (state: unknown): state is VehicleState => {
  const s = state as VehicleState | undefined;
  return Boolean(
    s && [s.x, s.z, s.yaw, s.speed, s.steering].every(Number.isFinite)
  );
};

const isFinitePos = (pos: unknown): pos is LobbyPos => {
  const p = pos as LobbyPos | undefined;
  return Boolean(p && [p.x, p.z, p.yaw].every(Number.isFinite));
};

/** Fetch open rooms over HTTP (used by the session browser). */
export async function fetchSessions(port = LAN_PORT): Promise<Session[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${getServerAddresses(port).http}/api/lan/rooms`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Server responded ${response.status}`);
    const data = await response.json();
    return Array.isArray(data?.sessions) ? data.sessions : [];
  } finally {
    window.clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* The hook                                                            */
/* ------------------------------------------------------------------ */

export function useLanRoom(port = LAN_PORT) {
  const addresses = useMemo(() => getServerAddresses(port), [port]);

  const [status, setStatus] = useState<ConnectionStatus>("DISCONNECTED");
  const [notice, setNotice] = useState<{ text: string; tone: MessageTone }>({
    text: "",
    tone: "info",
  });
  const [loading, setLoading] = useState(false);
  const [room, setRoom] = useState<Room | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [typing, setTypingMap] = useState<Record<string, number>>({});
  const [emotes, setEmotes] = useState<Record<string, ActiveEmote>>({});
  const [startAt, setStartAt] = useState<number | null>(null);
  const [raceData, setRaceData] = useState<LANRaceData | null>(null);
  const [raceViewOpen, setRaceViewOpen] = useState(false);
  const [remoteVehicles, setRemoteVehicles] = useState<RemoteVehicle[]>([]);
  /** live standings during a race */
  const [results, setResults] = useState<RaceResult[]>([]);
  /** final standings of the last race, shown in the LAN room */
  const [lastResults, setLastResults] = useState<RaceResult[] | null>(null);
  const [flags, setFlags] = useState<RaceFlags>({ red: false, yellow: [] });
  const [flagEvent, setFlagEvent] = useState<FlagEvent | null>(null);

  /** Live lobby positions; read from useFrame so moving doesn't re-render React. */
  const lobbyPositions = useRef(new Map<string, LobbyPos>());

  const socketRef = useRef<WebSocket | null>(null);
  const manualCloseRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const keepAliveRef = useRef<number | null>(null);
  const activeCodeRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const nameRef = useRef("Driver");
  const myIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const clockOffsetRef = useRef(0);
  const serverVersionRef = useRef(0);
  const pendingReadyRef = useRef<{ want: boolean; timer: number } | null>(null);

  const notify = useCallback((text: string, tone: MessageTone = "info") => {
    if (!mountedRef.current) return;
    setNotice({ text, tone });
  }, []);

  const clearTimers = useCallback(() => {
    for (const ref of [reconnectTimerRef, connectTimerRef]) {
      if (ref.current !== null) {
        window.clearTimeout(ref.current);
        ref.current = null;
      }
    }
    if (keepAliveRef.current !== null) {
      window.clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  }, []);

  const resetRoomState = useCallback(() => {
    setRoom(null);
    setMyId(null);
    myIdRef.current = null;
    setChat([]);
    setTypingMap({});
    setEmotes({});
    setStartAt(null);
    setRaceData(null);
    setRaceViewOpen(false);
    setRemoteVehicles([]);
    setResults([]);
    setLastResults(null);
    setFlags({ red: false, yellow: [] });
    setFlagEvent(null);
    lobbyPositions.current.clear();
  }, []);

  const applyRoom = useCallback((next: Room) => {
    setRoom(next);
    for (const player of next.players) {
      // Never overwrite our own position from the server echo; we are the source of truth.
      if (player.id === myIdRef.current && lobbyPositions.current.has(player.id)) continue;
      if (isFinitePos(player.pos)) lobbyPositions.current.set(player.id, player.pos);
    }
    for (const id of [...lobbyPositions.current.keys()]) {
      if (!next.players.some((p) => p.id === id)) lobbyPositions.current.delete(id);
    }
  }, []);

  const send = useCallback((payload: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(payload));
    return true;
  }, []);

  /* ---------------- connect / join ---------------- */

  const connectToRoom = useCallback(
    (code: string, options: { reconnect?: boolean } = {}) => {
      clearTimers();
      manualCloseRef.current = false;

      const previous = socketRef.current;
      socketRef.current = null;
      previous?.close();

      activeCodeRef.current = code;
      setStatus(options.reconnect ? "RECONNECTING" : "CONNECTING");
      setLoading(true);

      if (!options.reconnect) {
        resetRoomState();
        notify("Connecting to LAN server...");
      }

      let socket: WebSocket;
      try {
        socket = new WebSocket(addresses.ws);
      } catch {
        setStatus("CONNECTION FAILED");
        setLoading(false);
        notify("Invalid LAN server address.", "error");
        return;
      }

      socketRef.current = socket;
      let joined = false;
      let failed = false;

      connectTimerRef.current = window.setTimeout(() => {
        if (socketRef.current === socket && !joined) {
          failed = true;
          notify("The LAN server did not respond. Is the host's server running?", "error");
          socket.close();
        }
      }, CONNECT_TIMEOUT_MS);

      socket.onopen = () => {
        socket.send(
          JSON.stringify({
            type: "join",
            roomCode: code,
            playerName: nameRef.current,
            car: (() => {
              try {
                return localStorage.getItem("overdrive.lan.car") || undefined;
              } catch {
                return undefined;
              }
            })(),
            resumeToken: tokenRef.current ?? undefined,
          })
        );
      };

      socket.onmessage = (event) => {
        if (socketRef.current !== socket) return;

        let data: any;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!data || typeof data.type !== "string") return;

        switch (data.type) {
          case "error": {
            const text = typeof data.message === "string" ? data.message : "Something went wrong.";
            if (!joined) {
              // Couldn't get into the room: stop here.
              failed = true;
              tokenRef.current = null;
              writeStoredSession(null);
              manualCloseRef.current = true;
              notify(text, "error");
              socket.close();
            } else {
              // In-room errors (rate limit, host-only actions) never kick you out.
              notify(text, "error");
            }
            break;
          }

          case "joined": {
            joined = true;
            if (connectTimerRef.current !== null) {
              window.clearTimeout(connectTimerRef.current);
              connectTimerRef.current = null;
            }
            reconnectAttemptsRef.current = 0;

            const playerId: string | null = typeof data.playerId === "string" ? data.playerId : null;
            myIdRef.current = playerId;
            setMyId(playerId);

            if (typeof data.resumeToken === "string") {
              tokenRef.current = data.resumeToken;
              writeStoredSession({ code, token: data.resumeToken, savedAt: Date.now() });
            }

            serverVersionRef.current = typeof data.serverVersion === "number" ? data.serverVersion : 0;

            applyRoom(data.room);
            setChat(Array.isArray(data.chatHistory) ? data.chatHistory : []);
            if (data.room?.status !== "countdown") setStartAt(null);
            if (data.room?.status !== "racing") {
              setRaceData(null);
              setRaceViewOpen(false);
            }
            setJoinUrl((current) => current || buildInviteUrl(data.room.roomCode));
            setStatus("CONNECTED");
            setLoading(false);

            keepAliveRef.current = window.setInterval(() => {
              send({ type: "ping" });
            }, KEEPALIVE_MS);

            if (serverVersionRef.current < REQUIRED_SERVER_VERSION) {
              notify(OLD_SERVER_MESSAGE, "error");
              console.warn("[LAN]", OLD_SERVER_MESSAGE, "server version:", serverVersionRef.current);
              break;
            }

            notify(
              options.reconnect
                ? "Reconnected. Your seat was saved."
                : data.isHost
                  ? "You are hosting this LAN room."
                  : "You're in the LAN room.",
              "success"
            );
            break;
          }

          case "room-update": {
            if (data.room) {
              applyRoom(data.room);
              const pending = pendingReadyRef.current;
              const mine = data.room.players?.find((p: Player) => p.id === myIdRef.current);
              if (pending && mine && Boolean(mine.ready) === pending.want) {
                window.clearTimeout(pending.timer);
                pendingReadyRef.current = null;
              }
            }
            break;
          }

          case "settings-update": {
            if (data.settings) {
              setRoom((current) => (current ? { ...current, settings: data.settings } : current));
            }
            break;
          }

          case "chat-message": {
            const message = data.message as ChatMessage | undefined;
            if (!message || typeof message.text !== "string") break;
            setChat((current) => [...current.slice(-79), message]);
            if (message.playerId) {
              setTypingMap((current) => {
                if (!current[message.playerId!]) return current;
                const next = { ...current };
                delete next[message.playerId!];
                return next;
              });
            }
            break;
          }

          case "typing": {
            if (typeof data.playerId !== "string") break;
            setTypingMap((current) => {
              const next = { ...current };
              if (data.typing) next[data.playerId] = Date.now();
              else delete next[data.playerId];
              return next;
            });
            break;
          }

          case "emote": {
            if (typeof data.playerId !== "string" || typeof data.emote !== "string") break;
            setEmotes((current) => ({
              ...current,
              [data.playerId]: { emote: data.emote as EmoteId, at: Date.now() },
            }));
            break;
          }

          case "lobby-move": {
            if (typeof data.playerId === "string" && isFinitePos(data.pos)) {
              lobbyPositions.current.set(data.playerId, data.pos);
            }
            break;
          }

          case "vehicle-state": {
            const playerId = typeof data.playerId === "string" ? data.playerId : null;
            if (!playerId || !isFiniteVehicle(data.state)) break;
            setRemoteVehicles((current) => {
              const next = current.filter((entry) => entry.playerId !== playerId);
              next.push({ playerId, state: data.state });
              return next;
            });
            break;
          }

          case "vehicle-snapshot": {
            const vehicles: RemoteVehicle[] = Array.isArray(data.vehicles)
              ? data.vehicles.flatMap((entry: any) =>
                  entry && typeof entry.playerId === "string" && isFiniteVehicle(entry.state)
                    ? [{ playerId: entry.playerId, state: entry.state }]
                    : []
                )
              : [];
            setRemoteVehicles(vehicles);
            break;
          }

          case "match-starting": {
            if (typeof data.startAt !== "number") break;
            if (typeof data.serverNow === "number") {
              clockOffsetRef.current = data.serverNow - Date.now();
            }
            setStartAt(data.startAt - clockOffsetRef.current);
            setRoom((current) =>
              current
                ? { ...current, status: "countdown", settings: data.settings ?? current.settings }
                : current
            );
            break;
          }

          case "match-started": {
            if (!data.race || !Array.isArray(data.race.players)) break;
            if (typeof data.race.serverNow === "number") {
              clockOffsetRef.current = data.race.serverNow - Date.now();
            }
            const goAt =
              typeof data.race.goAt === "number" ? data.race.goAt - clockOffsetRef.current : undefined;
            setRaceData({ ...data.race, goAt });
            setFlags(data.race.flags ?? { red: false, yellow: [] });
            setFlagEvent(null);
            setResults([]);
            setLastResults(null);
            setRaceViewOpen(true);
            setRemoteVehicles([]);
            setStartAt(null);
            setRoom((current) => (current ? { ...current, status: "racing" } : current));
            notify("Lights out! Race session started.", "success");
            break;
          }

          case "flags": {
            if (data.flags) {
              setFlags({ red: Boolean(data.flags.red), yellow: Array.isArray(data.flags.yellow) ? data.flags.yellow : [] });
            }
            if (data.event && typeof data.event.kind === "string") {
              setFlagEvent({ ...data.event, at: Date.now() });
            }
            break;
          }

          case "race-results": {
            if (Array.isArray(data.results)) setResults(data.results);
            break;
          }

          case "race-ended": {
            if (Array.isArray(data.results) && data.results.length) {
              setLastResults(data.results);
            }
            setResults([]);
            setFlags({ red: false, yellow: [] });
            setFlagEvent(null);
            setRaceData(null);
            setRaceViewOpen(false);
            setRemoteVehicles([]);
            setRoom((current) => (current ? { ...current, status: "waiting" } : current));
            notify(typeof data.reason === "string" ? data.reason : "Race finished.", "info");
            break;
          }

          case "match-cancelled": {
            setStartAt(null);
            setRoom((current) => (current ? { ...current, status: "waiting" } : current));
            notify(typeof data.reason === "string" ? data.reason : "The host cancelled the race countdown.");
            break;
          }

          case "host-changed": {
            if (typeof data.hostId !== "string") break;
            setRoom((current) => (current ? { ...current, hostId: data.hostId } : current));
            if (data.hostId === myIdRef.current) notify("Host control transferred to you.", "success");
            break;
          }

          case "kicked": {
            manualCloseRef.current = true;
            tokenRef.current = null;
            writeStoredSession(null);
            notify(typeof data.message === "string" ? data.message : "You were removed from the room.", "error");
            break;
          }

          default:
            break;
        }
      };

      socket.onerror = () => {
        if (socketRef.current === socket) failed = true;
      };

      socket.onclose = () => {
        if (socketRef.current !== socket) return;
        socketRef.current = null;
        clearTimers();
        if (!mountedRef.current) return;
        setLoading(false);

        const canRetry =
          !manualCloseRef.current &&
          activeCodeRef.current &&
          (joined || options.reconnect) &&
          reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS;

        if (canRetry) {
          reconnectAttemptsRef.current += 1;
          const attempt = reconnectAttemptsRef.current;
          const delay = Math.min(1000 * 2 ** (attempt - 1), 4000);
          setStatus("RECONNECTING");
          notify(`Connection lost. Reconnecting (${attempt}/${MAX_RECONNECT_ATTEMPTS})...`, "error");
          reconnectTimerRef.current = window.setTimeout(() => {
            if (activeCodeRef.current) connectToRoom(activeCodeRef.current, { reconnect: true });
          }, delay);
          return;
        }

        const wasKicked = manualCloseRef.current && joined;
        resetRoomState();
        activeCodeRef.current = null;

        if (failed || (!joined && !manualCloseRef.current)) {
          setStatus("CONNECTION FAILED");
          setNotice((current) =>
            current.tone === "error" && current.text && !current.text.startsWith("Connection lost")
              ? current
              : { text: "Cannot reach the LAN server. Check that the host started it.", tone: "error" }
          );
        } else {
          setStatus("DISCONNECTED");
          if (joined && !wasKicked && !manualCloseRef.current) {
            notify("Disconnected from the room.", "error");
          }
        }
      };
    },
    [addresses.ws, applyRoom, clearTimers, notify, resetRoomState, send]
  );

  /* ---------------- lifecycle ---------------- */

  useEffect(() => {
    mountedRef.current = true;

    // Refreshed the page inside a room? Take the same seat back.
    const stored = readStoredSession();
    if (stored && Date.now() - stored.savedAt < RESUME_WINDOW_MS) {
      tokenRef.current = stored.token;
      nameRef.current = loadStoredName();
      connectToRoom(stored.code, { reconnect: true });
    } else if (stored) {
      writeStoredSession(null);
    }

    // Keep the saved session fresh while the tab is open.
    const refresh = window.setInterval(() => {
      if (tokenRef.current && activeCodeRef.current) {
        writeStoredSession({ code: activeCodeRef.current, token: tokenRef.current, savedAt: Date.now() });
      }
    }, 5000);

    return () => {
      mountedRef.current = false;
      manualCloseRef.current = true;
      window.clearInterval(refresh);
      clearTimers();
      socketRef.current?.close();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Typing indicators and emotes expire on their own.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingMap((current) => {
        const stale = Object.entries(current).filter(([, at]) => now - at > 4500);
        if (!stale.length) return current;
        const next = { ...current };
        for (const [id] of stale) delete next[id];
        return next;
      });
      setEmotes((current) => {
        const stale = Object.entries(current).filter(([, e]) => now - e.at > 3200);
        if (!stale.length) return current;
        const next = { ...current };
        for (const [id] of stale) delete next[id];
        return next;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  /* ---------------- public actions ---------------- */

  const hostRoom = useCallback(
    async (playerName: string, settings: HostSettings) => {
      const name = playerName.trim();
      if (!name) {
        notify("Enter your driver name first.", "error");
        return;
      }
      nameRef.current = name;
      tokenRef.current = null;
      setLoading(true);
      setStatus("CONNECTING");
      notify("Creating LAN room...");

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const response = await fetch(`${addresses.http}/api/lan/rooms`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerName: name, ...settings }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || `The LAN server rejected the request (${response.status}).`);
        }
        if (!data?.roomCode) throw new Error("The LAN server did not return a room code.");

        setJoinUrl(data.joinUrl || buildInviteUrl(data.roomCode));
        connectToRoom(data.roomCode);
      } catch (error) {
        setLoading(false);
        setStatus("CONNECTION FAILED");
        if (error instanceof DOMException && error.name === "AbortError") {
          notify("The LAN server took too long to respond. Is it running?", "error");
        } else if (error instanceof TypeError) {
          notify(`Cannot reach the LAN server at ${addresses.http}.`, "error");
        } else {
          notify(error instanceof Error ? error.message : "Could not create the room.", "error");
        }
      } finally {
        window.clearTimeout(timeout);
      }
    },
    [addresses.http, connectToRoom, notify]
  );

  const joinRoom = useCallback(
    (playerName: string, rawCode: string) => {
      const name = playerName.trim();
      const code = sanitizeCode(rawCode);
      if (!name) {
        notify("Enter your driver name first.", "error");
        return;
      }
      if (code.length !== ROOM_CODE_LENGTH) {
        notify(`Enter a valid ${ROOM_CODE_LENGTH}-character room code.`, "error");
        return;
      }
      nameRef.current = name;
      tokenRef.current = null;
      setJoinUrl("");
      connectToRoom(code);
    },
    [connectToRoom, notify]
  );

  const leave = useCallback(() => {
    manualCloseRef.current = true;
    clearTimers();
    send({ type: "leave-room" });
    const socket = socketRef.current;
    socketRef.current = null;
    socket?.close(1000, "Player left");
    activeCodeRef.current = null;
    tokenRef.current = null;
    reconnectAttemptsRef.current = 0;
    writeStoredSession(null);
    resetRoomState();
    setJoinUrl("");
    setStatus("DISCONNECTED");
    setLoading(false);
    notify("You left the room.");
  }, [clearTimers, notify, resetRoomState, send]);

  const sendChat = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, CHAT_MAX_LENGTH);
      if (!clean) return false;
      return send({ type: "chat-message", text: clean });
    },
    [send]
  );

  const setTyping = useCallback((value: boolean) => send({ type: "typing", typing: value }), [send]);
  const setReady = useCallback(
    (ready: boolean) => {
      if (!send({ type: "set-ready", ready })) {
        notify("Not connected to the LAN server, so READY can't be sent.", "error");
        return false;
      }
      // If the server never confirms, say why instead of silently doing nothing.
      if (pendingReadyRef.current) window.clearTimeout(pendingReadyRef.current.timer);
      pendingReadyRef.current = {
        want: ready,
        timer: window.setTimeout(() => {
          pendingReadyRef.current = null;
          notify(
            serverVersionRef.current < REQUIRED_SERVER_VERSION
              ? OLD_SERVER_MESSAGE
              : "The server didn't confirm READY. Check the server terminal for errors.",
            "error"
          );
        }, 2500),
      };
      return true;
    },
    [notify, send]
  );
  const setColor = useCallback((color: string) => send({ type: "set-color", color }), [send]);
  const setCar = useCallback(
    (car: string) => {
      try {
        localStorage.setItem("overdrive.lan.car", car);
      } catch {
        /* storage unavailable */
      }
      return send({ type: "set-car", car });
    },
    [send]
  );

  const sendEmote = useCallback(
    (emote: EmoteId) => {
      if (send({ type: "emote", emote }) && myIdRef.current) {
        // Show it on our own avatar straight away.
        setEmotes((current) => ({ ...current, [myIdRef.current!]: { emote, at: Date.now() } }));
      }
    },
    [send]
  );

  const moveAvatar = useCallback(
    (pos: LobbyPos) => {
      if (myIdRef.current) lobbyPositions.current.set(myIdRef.current, pos);
      send({ type: "lobby-move", ...pos });
    },
    [send]
  );

  const kickPlayer = useCallback((playerId: string) => send({ type: "kick-player", playerId }), [send]);
  const makeHost = useCallback((playerId: string) => send({ type: "transfer-host", playerId }), [send]);

  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>) => send({ type: "update-settings", settings }),
    [send]
  );

  const startMatch = useCallback(
    (startInSeconds: number) => send({ type: "start-match", startInSeconds }),
    [send]
  );
  const cancelMatch = useCallback(() => send({ type: "cancel-match" }), [send]);
  const endRace = useCallback(() => send({ type: "end-race" }), [send]);
  const finishRace = useCallback(
    (bestLapMs: number | null, extra: { penaltyMs?: number; pits?: number } = {}) =>
      send({ type: "race-finish", bestLapMs, ...extra }),
    [send]
  );
  const reportIncident = useCallback((sector: number) => send({ type: "incident", sector }), [send]);
  const setRedFlag = useCallback((on: boolean) => send({ type: "red-flag", on }), [send]);

  const sendVehicleState = useCallback(
    (state: VehicleState) => {
      send({ type: "vehicle-state", state });
    },
    [send]
  );

  const actions = useMemo(
    () => ({
      hostRoom,
      joinRoom,
      leave,
      sendChat,
      setTyping,
      setReady,
      setColor,
      setCar,
      sendEmote,
      moveAvatar,
      kickPlayer,
      makeHost,
      updateSettings,
      startMatch,
      cancelMatch,
      endRace,
      finishRace,
      reportIncident,
      setRedFlag,
      sendVehicleState,
    }),
    [
      hostRoom, joinRoom, leave, sendChat, setTyping, setReady, setColor, setCar, sendEmote,
      moveAvatar, kickPlayer, makeHost, updateSettings, startMatch, cancelMatch, endRace,
      finishRace, reportIncident, setRedFlag, sendVehicleState,
    ]
  );

  /* ---------------- derived ---------------- */

  const hostId = room?.hostId ?? room?.players[0]?.id;
  const isHost = Boolean(myId && hostId === myId);
  const me = room?.players.find((p) => p.id === myId) ?? null;
  const isActive = status === "CONNECTED" || status === "CONNECTING" || status === "RECONNECTING";

  return {
    addresses,
    status,
    notice,
    notify,
    loading,
    isActive,
    room,
    me,
    myId,
    hostId,
    isHost,
    joinUrl,
    chat,
    typing,
    emotes,
    startAt,
    raceData,
    raceViewOpen,
    setRaceViewOpen,
    remoteVehicles,
    results,
    lastResults,
    flags,
    flagEvent,
    clearLastResults: () => setLastResults(null),
    lobbyPositions,
    actions,
  };
}

export type LanRoomApi = ReturnType<typeof useLanRoom>;
