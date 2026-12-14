/**
 * LANRaceScene.tsx
 * The LAN race: everyone on the same circuit (lanTrack.ts), standing start
 * with F1 lights, 3 laps, live positions, minimap and results.
 */
import type { MutableRefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
  fromStart,
  getTrack,
  gridSlot,
  inPitGap,
  inPitZone,
  locate,
  minimapPath,
  pitOuterAt,
  ribbonGeometry,
  sampleAt,
  sectorOf,
  wallGeometry,
  yawFor,
  type Track,
  type TrackEnvironment,
} from "./lanTrack";
import { Objectives, RpmGauge, SpeedGauge, gearbox, type GaugeState, type Objective } from "./lanHud";
import { CarModel } from "./lanCar";
import { carSpec, type CarSpec } from "./lanCars";
import { AdBoards, Atmosphere, Floodlights, Grandstand, RubberMarks, Skyline, Trees, useSurfaceTextures, useWindowTexture } from "./lanWorld";
import { RaceAudio } from "./lanAudio";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type VehicleState = {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steering: number;
  nitro: boolean;
  lap?: number;
  progress?: number;
  finished?: boolean;
  pit?: boolean;
  tyre?: Compound;
  updatedAt?: number;
};

type Compound = "S" | "M" | "H";

/** Tyre compounds: softs are fastest but wear quickest. Wear is % per second at full load. */
const COMPOUNDS: Record<Compound, { name: string; color: string; grip: number; wear: number; window: [number, number] }> = {
  S: { name: "SOFT", color: "#ff3b3b", grip: 1.1, wear: 0.95, window: [85, 105] },
  M: { name: "MEDIUM", color: "#ffd23b", grip: 1.0, wear: 0.62, window: [90, 110] },
  H: { name: "HARD", color: "#f2f2f2", grip: 0.92, wear: 0.42, window: [95, 118] },
};

type RaceFlags = { red: boolean; yellow: number[] };
type FlagEvent = { kind: "yellow" | "green" | "red"; text: string; sector?: number; at: number };

type RemoteVehicle = { playerId: string; state: VehicleState };
type RacePlayer = { id: string; name: string; color?: string; car?: string };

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

export type RaceInfo = {
  roomCode: string;
  world: string;
  timeOfDay: "day" | "night" | "sunset";
  trackEnvironment: TrackEnvironment;
  startedAt: number;
  /** local-clock time the lights go out */
  goAt?: number;
  laps?: number;
  players: RacePlayer[];
};

type LANRaceSceneProps = {
  race: RaceInfo;
  myId: string | null;
  remoteVehicles: RemoteVehicle[];
  results: RaceResult[];
  flags: RaceFlags;
  flagEvent: FlagEvent | null;
  sendVehicleState: (state: VehicleState) => void;
  onFinish: (bestLapMs: number | null, extra: { penaltyMs: number; pits: number }) => void;
  onIncident: (sector: number) => void;
  onExit: () => void;
};

type Local = VehicleState & {
  hint: number;
  lap: number;
  rel: number;
  lapStartAt: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  nitroTank: number;
  finishedAt: number | null;
  wrongWay: boolean;
  offTrack: boolean;
  lastWallAt: number;
  // tyres: wear % for FL, FR, RL, RR
  tyre: Compound;
  nextTyre: Compound;
  wear: [number, number, number, number];
  temp: number;
  grip: number;
  // driver
  hydration: number;
  bottle: number;
  lastSipAt: number;
  jitter: number;
  jitterAt: number;
  // pit lane
  inPit: boolean;
  pitServed: boolean;
  pitStopUntil: number | null;
  pits: number;
  // flags
  penaltyMs: number;
  stoppedSince: number | null;
  lastIncidentAt: number;
  // feel
  velYaw: number; // direction the car is actually travelling (slides when it differs from yaw)
  slip: number; // 0..1
  throttle: number; // 0..1
  braking: boolean;
  lastGear: number;
  shiftUntil: number;
  shake: number;
  impact: number; // last hit strength, read by the audio
  camMode: number; // 0 chase, 1 far chase, 2 bumper
};

type Hud = {
  speed: number;
  lap: number;
  rel: number;
  lapTime: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  nitroTank: number;
  wrongWay: boolean;
  offTrack: boolean;
  finished: boolean;
  x: number;
  z: number;
  now: number;
  tyre: Compound;
  nextTyre: Compound;
  wear: [number, number, number, number];
  temp: number;
  grip: number;
  hydration: number;
  bottle: number;
  inPit: boolean;
  pitStopLeft: number;
  pits: number;
  penaltyMs: number;
  sector: number;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const FALLBACK_COLORS = ["#ff2a2a", "#2a8cff", "#39ff9a", "#ffb02e", "#b84dff", "#ff4fd1", "#00e5ff", "#f3f3f3"];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const fmt = (ms: number | null | undefined) => {
  if (ms == null || !Number.isFinite(ms)) return "--:--.---";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, "0")}.${String(t).padStart(3, "0")}`;
};

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

const rgb = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* ------------------------------------------------------------------ */
/* Track visuals                                                       */
/* ------------------------------------------------------------------ */

function useCheckerTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 16;
    const ctx = c.getContext("2d")!;
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 4; y++) {
        ctx.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4";
        ctx.fillRect(x * 4, y * 4, 4, 4);
      }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

function TrackMesh({ track, env, night, playerCount }: { track: Track; env: TrackEnvironment; night: boolean; playerCount: number }) {
  const f1 = env === "f1-track";
  const hw = track.halfWidth;
  const wall = hw + track.runoff;

  const geo = useMemo(() => {
    const red = rgb("#d71920");
    const white = rgb("#eeeeee");
    const asphaltLine = rgb("#22252a");
    const concrete = rgb(night ? "#4b4f55" : "#8a8f96");
    const yellow = rgb("#e8b923");
    const n = track.samples.length;
    const uOf = (i: number) => i / n;
    const zone = (i: number) => inPitZone(track, uOf(i));
    const gap = (i: number) => inPitGap(track, uOf(i));
    const pit = track.pit;

    return {
      // pit lane: asphalt from the track edge (at the entry/exit) or the pit wall, out to the lane's outer edge
      pitRoad: ribbonGeometry(track, (i) => pitOuterAt(track, uOf(i)), (i) => (gap(i) ? -hw : -wall), 0.025, undefined, zone),
      pitLine: ribbonGeometry(track, pit.inner - 0.75, pit.inner - 0.5, 0.035, undefined, (i) => zone(i) && !gap(i)),
      pitWall: wallGeometry(track, (i) => pitOuterAt(track, uOf(i)) - 0.3, 1.1, () => concrete, zone),
      road: ribbonGeometry(track, -hw, hw, 0.02),
      line: ribbonGeometry(track, -1.7, 1.7, 0.023),
      edgeL: ribbonGeometry(track, hw - 0.45, hw - 0.2, 0.03),
      edgeR: ribbonGeometry(track, -hw + 0.2, -hw + 0.45, 0.03),
      center: f1
        ? null
        : ribbonGeometry(track, -0.14, 0.14, 0.03, (i) => (Math.floor(i / 4) % 2 ? asphaltLine : yellow)),
      curbL: ribbonGeometry(track, hw, hw + 1.3, 0.04, (i) => (Math.floor(i / 4) % 2 ? red : white)),
      curbR: ribbonGeometry(track, -hw - 1.3, -hw, 0.04, (i) => (Math.floor(i / 4) % 2 ? red : white)),
      runL: ribbonGeometry(track, hw + 1.3, wall, 0.01),
      runR: ribbonGeometry(track, -wall, -hw - 1.3, 0.01),
      wallL: wallGeometry(track, wall + 0.3, f1 ? 1.1 : 1.3, (i) => (f1 ? (Math.floor(i / 6) % 2 ? red : white) : concrete)),
      // right wall has gaps for the pit entry and exit
      wallR: wallGeometry(
        track,
        -wall - 0.3,
        f1 ? 1.1 : 1.3,
        (i) => (f1 ? (Math.floor(i / 6) % 2 ? red : white) : concrete),
        (i) => !gap(i)
      ),
    };
  }, [track, hw, wall, f1, night]);

  useEffect(
    () => () => Object.values(geo).forEach((g) => g?.dispose()),
    [geo]
  );

  const checker = useCheckerTexture();
  const tex = useSurfaceTextures(night);
  const start = sampleAt(track, track.startU);
  const startYaw = yawFor(start);

  const grid = useMemo(
    () => Array.from({ length: Math.max(playerCount, 2) }, (_, i) => gridSlot(track, i)),
    [track, playerCount]
  );

  return (
    <group>
      <mesh geometry={geo.road} receiveShadow>
        <meshStandardMaterial map={tex.asphalt} roughnessMap={tex.asphaltRough} roughness={0.95} metalness={0.02} />
      </mesh>
      {/* rubbered-in racing line */}
      <mesh geometry={geo.line} receiveShadow>
        <meshBasicMaterial color="#000000" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <RubberMarks track={track} />
      <mesh geometry={geo.edgeL}>
        <meshBasicMaterial color="#e9e9e9" />
      </mesh>
      <mesh geometry={geo.edgeR}>
        <meshBasicMaterial color="#e9e9e9" />
      </mesh>
      {geo.center && (
        <mesh geometry={geo.center}>
          <meshBasicMaterial vertexColors />
        </mesh>
      )}
      {f1 && (
        <>
          <mesh geometry={geo.curbL} receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.55} />
          </mesh>
          <mesh geometry={geo.curbR} receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.55} />
          </mesh>
        </>
      )}
      <mesh geometry={geo.runL} receiveShadow>
        <meshStandardMaterial map={f1 ? tex.gravel : tex.concrete} roughness={1} />
      </mesh>
      <mesh geometry={geo.runR} receiveShadow>
        <meshStandardMaterial map={f1 ? tex.gravel : tex.concrete} roughness={1} />
      </mesh>
      <mesh geometry={geo.wallL} castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.6} />
      </mesh>
      <mesh geometry={geo.wallR} castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.6} />
      </mesh>

      {/* pit lane */}
      <mesh geometry={geo.pitRoad} receiveShadow>
        <meshStandardMaterial map={tex.asphalt} color="#c9ccd2" roughness={0.9} />
      </mesh>
      <mesh geometry={geo.pitLine}>
        <meshBasicMaterial color="#f2f2f2" />
      </mesh>
      <mesh geometry={geo.pitWall} castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.7} />
      </mesh>
      <PitBox track={track} night={night} />

      {/* start / finish line */}
      <mesh position={[start.x, 0.045, start.z]} rotation={[-Math.PI / 2, 0, -startYaw]}>
        <planeGeometry args={[hw * 2, 1.6]} />
        <meshBasicMaterial map={checker} />
      </mesh>

      {/* grid boxes */}
      {grid.map((slot, i) => (
        <group key={i} position={[slot.x, 0.04, slot.z]} rotation={[0, -slot.yaw, 0]}>
          <mesh position={[0, 0, -1.9]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.6, 0.18]} />
            <meshBasicMaterial color="#f2f2f2" />
          </mesh>
          {[-1.3, 1.3].map((x) => (
            <mesh key={x} position={[x, 0, -1.4]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.18, 1.1]} />
              <meshBasicMaterial color="#f2f2f2" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** The pit box (yellow frame + crew) and the garage building behind the pit lane. */
function PitBox({ track, night }: { track: Track; night: boolean }) {
  const pit = track.pit;
  const s = sampleAt(track, pit.boxU);
  const lat = (pit.inner + pit.outer) / 2;
  const bx = s.x + s.nx * lat;
  const bz = s.z + s.nz * lat;
  const yaw = -yawFor(s);

  const mid = sampleAt(track, (pit.entryEndU + pit.exitStartU) / 2);
  const garageLat = pit.outer - 5.5;
  const garageLen = ((pit.exitStartU - pit.entryEndU + 1) % 1) * track.length;
  const gx = mid.x + mid.nx * garageLat;
  const gz = mid.z + mid.nz * garageLat;
  const bays = Math.max(3, Math.floor(garageLen / 7));

  return (
    <group>
      <group position={[bx, 0.04, bz]} rotation={[0, yaw, 0]}>
        {/* box outline */}
        {[
          [0, -3, 4.2, 0.25],
          [0, 3, 4.2, 0.25],
          [-2.1, 0, 0.25, 6],
          [2.1, 0, 0.25, 6],
        ].map(([x, z, w, d], i) => (
          <mesh key={i} position={[x, 0, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[w, d]} />
            <meshBasicMaterial color="#ffd400" />
          </mesh>
        ))}
        <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4, 5.8]} />
          <meshBasicMaterial color="#ffd400" transparent opacity={0.12} />
        </mesh>
        {/* crew */}
        {[
          [-2.8, -1.6],
          [-2.8, 1.6],
          [2.8, -1.6],
          [2.8, 1.6],
          [0, -4],
        ].map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, 0.85, 0]} castShadow>
              <capsuleGeometry args={[0.28, 0.9, 4, 8]} />
              <meshStandardMaterial color="#d71920" />
            </mesh>
            <mesh position={[0, 1.65, 0]}>
              <sphereGeometry args={[0.24, 10, 8]} />
              <meshStandardMaterial color="#111" />
            </mesh>
          </group>
        ))}
        {/* lollipop board */}
        <mesh position={[0, 2.1, -4.3]}>
          <circleGeometry args={[0.45, 16]} />
          <meshStandardMaterial color="#e10600" emissive="#e10600" emissiveIntensity={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* garages */}
      {/* +PI so the bay doors (local +z) face the pit lane */}
      <group position={[gx, 0, gz]} rotation={[0, Math.atan2(-mid.tz, mid.tx) + Math.PI, 0]}>
        <mesh position={[0, 3, 0]} castShadow receiveShadow>
          <boxGeometry args={[garageLen, 6, 7]} />
          <meshStandardMaterial color="#1b1c21" roughness={0.8} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <boxGeometry args={[garageLen + 2, 0.4, 9]} />
          <meshStandardMaterial color="#d71920" />
        </mesh>
        {Array.from({ length: bays }, (_, i) => (
          <mesh key={i} position={[-garageLen / 2 + (i + 0.5) * (garageLen / bays), 2.2, 3.51]}>
            <planeGeometry args={[garageLen / bays - 1.2, 4]} />
            <meshStandardMaterial
              color="#f2efe6"
              emissive="#fff3d6"
              emissiveIntensity={night ? 0.9 : 0.25}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Marshal posts: 2 per sector, on the left side. Panels show the sector's flag. */
function MarshalPosts({
  track,
  flagsRef,
}: {
  track: Track;
  flagsRef: MutableRefObject<{ flags: RaceFlags; event: FlagEvent | null; finalLap: boolean }>;
}) {
  const posts = useMemo(
    () =>
      Array.from({ length: 6 }, (_, k) => {
        const u = track.startU + (k + 0.5) / 6;
        const s = sampleAt(track, u);
        const off = track.halfWidth + track.runoff + 1.4;
        return {
          sector: Math.floor(k / 2),
          x: s.x + s.nx * off,
          z: s.z + s.nz * off,
          yaw: Math.atan2(-s.nx, -s.nz), // panel faces the track
        };
      }),
    [track]
  );
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }) => {
    const { flags, event } = flagsRef.current;
    const blink = Math.sin(clock.elapsedTime * 9) > 0;
    const recentGreen = event && event.kind === "green" && Date.now() - event.at < 4000;
    posts.forEach((p, i) => {
      const m = mats.current[i];
      if (!m) return;
      let c = "#1a1a1a";
      let glow = 0;
      if (flags.red) {
        c = "#e10600";
        glow = 2;
      } else if (flags.yellow.includes(p.sector)) {
        c = blink ? "#ffd400" : "#3a3000";
        glow = blink ? 2 : 0.2;
      } else if (recentGreen && (event!.sector === undefined || event!.sector === p.sector)) {
        c = "#1fd16b";
        glow = 2;
      }
      m.color.copy(color.set(c));
      m.emissive.copy(color);
      m.emissiveIntensity = glow;
    });
  });

  return (
    <group>
      {posts.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.yaw, 0]}>
          <mesh position={[0, 1.6, 0]}>
            <boxGeometry args={[1.4, 3.2, 1.2]} />
            <meshStandardMaterial color="#e6e6e6" />
          </mesh>
          <mesh position={[0, 2.5, 0.62]}>
            <planeGeometry args={[1.1, 0.75]} />
            <meshStandardMaterial ref={(m) => (mats.current[i] = m)} color="#1a1a1a" toneMapped={false} />
          </mesh>
          <mesh position={[0, 3.35, 0]}>
            <boxGeometry args={[1.6, 0.12, 1.4]} />
            <meshStandardMaterial color="#d71920" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Gantry({ track, lightsOn, go }: { track: Track; lightsOn: number; go: boolean }) {
  const s = sampleAt(track, track.startU);
  const span = track.halfWidth + track.runoff + 0.8;
  return (
    <group position={[s.x, 0, s.z]} rotation={[0, -yawFor(s), 0]}>
      {[-span, span].map((x) => (
        <mesh key={x} position={[x, 3.6, 0]} castShadow>
          <boxGeometry args={[0.5, 7.2, 0.5]} />
          <meshStandardMaterial color="#1a1a1e" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 6.9, 0]} castShadow>
        <boxGeometry args={[span * 2 + 0.6, 1.1, 0.7]} />
        <meshStandardMaterial color="#121215" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 6.9, 0.36]}>
        <planeGeometry args={[9, 0.7]} />
        <meshBasicMaterial color="#d71920" />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const on = !go && i < lightsOn;
        const color = go ? "#39ff9a" : on ? "#ff1a1a" : "#2a0606";
        return (
          <group key={i} position={[-3 + i * 1.5, 5.75, 0.38]}>
            <mesh>
              <boxGeometry args={[0.9, 1.4, 0.3]} />
              <meshStandardMaterial color="#0b0b0d" />
            </mesh>
            {[0.32, -0.32].map((y) => (
              <mesh key={y} position={[0, y, 0.17]}>
                <circleGeometry args={[0.26, 20]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={on ? 3 : go ? 1 : 0.2}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** Grandstands, floodlights (F1) or city blocks and street lamps (road), plus palms. */
function Scenery({ track, env, night }: { track: Track; env: TrackEnvironment; night: boolean }) {
  const f1 = env === "f1-track";
  const wall = track.halfWidth + track.runoff;

  const items = useMemo(() => {
    const rand = seeded(f1 ? 7 : 11);
    const n = track.samples.length;
    const clearOfTrack = (x: number, z: number, margin: number) => {
      for (let i = 0; i < n; i += 4) {
        const s = track.samples[i];
        if ((s.x - x) ** 2 + (s.z - z) ** 2 < margin * margin) return false;
      }
      // keep the pit lane and garages clear
      const loc = locate(track, x, z);
      if (inPitZone(track, loc.u) && loc.lateral < 0 && loc.lateral > track.pit.outer - 14) return false;
      return true;
    };

    const buildings: { x: number; z: number; w: number; d: number; h: number; yaw: number; hue: string }[] = [];
    const lamps: { x: number; z: number; yaw: number }[] = [];
    const palms: { x: number; z: number; s: number }[] = [];
    const stands: { x: number; z: number; yaw: number; len: number }[] = [];

    for (let i = 0; i < n; i += 14) {
      const s = track.samples[i];
      for (const side of [1, -1]) {
        if (!f1) {
          const off = wall + 9 + rand() * 6;
          const x = s.x + s.nx * off * side;
          const z = s.z + s.nz * off * side;
          const w = 8 + rand() * 6;
          if (clearOfTrack(x, z, wall + 5 + w * 0.6)) {
            buildings.push({
              x, z, w, d: 7 + rand() * 6, h: 8 + rand() * 30,
              yaw: Math.atan2(-s.tz, s.tx),
              hue: ["#d9dce2", "#e3d8cb", "#c8d3da", "#d8d2c4"][Math.floor(rand() * 4)],
            });
          }
        }
        if (i % 42 === 0 && (side === 1 || clearOfTrack(s.x - s.nx * (wall + 1.6), s.z - s.nz * (wall + 1.6), 0))) {
          const off = wall + 1.6;
          // arm (local +z) points back over the track
          lamps.push({ x: s.x + s.nx * off * side, z: s.z + s.nz * off * side, yaw: Math.atan2(-s.nx * side, -s.nz * side) });
        }
        if (rand() < 0.45) {
          const off = wall + 4 + rand() * (f1 ? 30 : 5);
          const x = s.x + s.nx * off * side;
          const z = s.z + s.nz * off * side;
          if (clearOfTrack(x, z, wall + 3)) palms.push({ x, z, s: 0.8 + rand() * 0.6 });
        }
      }
    }

    if (f1) {
      // grandstands on the outside of the start straight (the pits are on the other side)
      for (const u of [track.startU - 0.03, track.startU + 0.02]) {
        const s = sampleAt(track, u);
        for (const side of [1]) {
          const off = wall + 7;
          // tiers step away from the track (local +x), length runs along it
          stands.push({ x: s.x + s.nx * off * side, z: s.z + s.nz * off * side, yaw: Math.atan2(-s.nz * side, s.nx * side), len: 34 });
        }
      }
    }
    return { buildings, lamps, palms, stands };
  }, [track, f1, wall]);

  const buildingRef = useRef<THREE.InstancedMesh>(null);
  const windows = useWindowTexture(night);

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    if (buildingRef.current) {
      items.buildings.forEach((b, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
        m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
        buildingRef.current!.setMatrixAt(i, m);
        buildingRef.current!.setColorAt(i, color.set(b.hue));
      });
      buildingRef.current.instanceMatrix.needsUpdate = true;
      if (buildingRef.current.instanceColor) buildingRef.current.instanceColor.needsUpdate = true;
    }
  }, [items]);

  return (
    <group>
      {items.buildings.length > 0 && (
        <instancedMesh ref={buildingRef} args={[undefined, undefined, items.buildings.length]} castShadow receiveShadow>
          <boxGeometry />
          <meshStandardMaterial
            map={windows}
            emissiveMap={night ? windows : null}
            emissive={night ? "#ffffff" : "#000000"}
            emissiveIntensity={night ? 1 : 0}
            roughness={0.6}
            metalness={0.15}
          />
        </instancedMesh>
      )}

      <Trees items={items.palms} night={night} />

      {items.lamps.map((l, i) => (
        <group key={i} position={[l.x, 0, l.z]} rotation={[0, l.yaw, 0]}>
          <mesh position={[0, 3.5, 0]}>
            <cylinderGeometry args={[0.08, 0.12, 7, 6]} />
            <meshStandardMaterial color="#333" />
          </mesh>
          <mesh position={[0, 7, 0.9]}>
            <boxGeometry args={[0.4, 0.15, 1.8]} />
            <meshStandardMaterial color="#222" />
          </mesh>
          <mesh position={[0, 6.9, 1.6]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.25, 10]} />
            <meshStandardMaterial color="#fff3d0" emissive="#fff3d0" emissiveIntensity={night ? 4 : 0.4} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {items.stands.map((st, i) => (
        <Grandstand key={i} x={st.x} z={st.z} yaw={st.yaw} len={st.len} />
      ))}
      <AdBoards track={track} />
      <Floodlights track={track} night={night} />
      <Skyline track={track} night={night} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cars                                                                */
/* ------------------------------------------------------------------ */

type CarMotion = { speed: number; steering: number; brake?: boolean };

function CarBody({ color, nitro, motion, carId }: { color: string; nitro: boolean; motion: () => CarMotion; carId?: string }) {
  const tail = carSpec(carId).length / 2 + 0.3;
  return (
    <group>
      <CarModel color={color} motion={motion} carId={carId} />
      {nitro &&
        [-0.35, 0.35].map((x) => (
          <mesh key={x} position={[x, 0.34, tail]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.12, 0.9, 10]} />
            <meshStandardMaterial color="#7fd8ff" emissive="#5ad1ff" emissiveIntensity={5} toneMapped={false} transparent opacity={0.85} />
          </mesh>
        ))}
    </group>
  );
}

function RemoteCar({ color, state, name, carId }: { color: string; state: VehicleState; name: string; carId?: string }) {
  const group = useRef<THREE.Group>(null);
  const yaw = useRef(state.yaw);
  const placed = useRef(false);
  const live = useRef(state);
  live.current = state;
  const motion = useMemo(() => () => ({ speed: live.current.speed, steering: live.current.steering }), []);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    if (!placed.current) {
      g.position.set(state.x, 0, state.z);
      yaw.current = state.yaw;
      placed.current = true;
    }
    const a = 1 - Math.exp(-delta * 12);
    g.position.x += (state.x - g.position.x) * a;
    g.position.z += (state.z - g.position.z) * a;
    yaw.current += Math.atan2(Math.sin(state.yaw - yaw.current), Math.cos(state.yaw - yaw.current)) * a;
    g.rotation.y = -yaw.current;
  });

  return (
    <group ref={group}>
      <CarBody color={color} nitro={state.nitro} motion={motion} carId={carId} />
      <Html position={[0, carSpec(carId).height + 0.8, 0]} center distanceFactor={22} zIndexRange={[10, 0]}>
        <div className="lrr-tag">
          <i style={{ background: color }} />
          {name}
        </div>
      </Html>
    </group>
  );
}

function LocalCar({ localRef, color, night, carId }: { localRef: MutableRefObject<Local>; color: string; night: boolean; carId?: string }) {
  const group = useRef<THREE.Group>(null);
  const [nitro, setNitro] = useState(false);
  const beam = useRef<THREE.SpotLight>(null);
  const aim = useRef<THREE.Object3D>(null);
  const motion = useMemo(
    () => () => {
      const l = localRef.current;
      return { speed: l.speed, steering: l.steering, brake: l.braking };
    },
    [localRef]
  );

  useEffect(() => {
    if (beam.current && aim.current) beam.current.target = aim.current;
  }, [night]);

  useFrame(() => {
    const g = group.current;
    const l = localRef.current;
    if (!g) return;
    g.position.set(l.x, 0, l.z);
    g.rotation.y = -l.yaw;
    if (l.nitro !== nitro) setNitro(l.nitro);
  });

  return (
    <group ref={group}>
      <CarBody color={color} nitro={nitro} motion={motion} carId={carId} />
      {/* headlight beam at night */}
      {night && (
        <>
          <object3D ref={aim} position={[0, 0, -22]} />
          <spotLight ref={beam} position={[0, 0.9, -2.2]} angle={0.5} penumbra={0.55} intensity={900} distance={70} decay={1.5} color="#fff4e0" />
        </>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Driving                                                             */
/* ------------------------------------------------------------------ */

function Driver({
  track,
  localRef,
  keysRef,
  remotesRef,
  flagsRef,
  goAt,
  laps,
  heat,
  car,
  onSend,
  onLap,
  onFinish,
  onIncident,
  onPitStop,
  audio,
}: {
  track: Track;
  localRef: MutableRefObject<Local>;
  keysRef: MutableRefObject<Set<string>>;
  remotesRef: MutableRefObject<RemoteVehicle[]>;
  flagsRef: MutableRefObject<{ flags: RaceFlags; event: FlagEvent | null; finalLap: boolean }>;
  goAt: number;
  laps: number;
  /** how fast the driver dehydrates (hotter in the day) */
  heat: number;
  /** chosen car: handling multipliers + size for the camera */
  car: CarSpec;
  onSend: (state: VehicleState) => void;
  onLap: () => void;
  onFinish: (bestLapMs: number | null, extra: { penaltyMs: number; pits: number }) => void;
  onIncident: (sector: number) => void;
  onPitStop: (phase: "start" | "done") => void;
  audio: MutableRefObject<RaceAudio | null>;
}) {
  const lastSend = useRef(0);
  const { camera } = useThree();
  const camLook = useRef(new THREE.Vector3());
  const camInit = useRef(false);
  const pit = track.pit;
  const boxLat = (pit.inner + pit.outer) / 2;
  const box = useMemo(() => {
    const s = sampleAt(track, pit.boxU);
    return { x: s.x + s.nx * boxLat, z: s.z + s.nz * boxLat };
  }, [track, pit.boxU, boxLat]);

  const incident = (u: number) => {
    const l = localRef.current;
    const now = Date.now();
    if (now - l.lastIncidentAt < 4000) return;
    l.lastIncidentAt = now;
    onIncident(sectorOf(track, u));
  };

  const step = (dt: number) => {
    const l = localRef.current;
    const now = Date.now();
    const keys = keysRef.current;
    const { flags } = flagsRef.current;
    const racing = now >= goAt && l.finishedAt === null;

    /* ---- pit stop in progress ---- */
    if (l.pitStopUntil !== null) {
      l.speed = 0;
      if (now >= l.pitStopUntil) {
        l.tyre = l.nextTyre;
        l.wear = [0, 0, 0, 0];
        l.temp = 70; // tyre blankets
        l.bottle = 100;
        l.hydration = Math.min(100, l.hydration + 35);
        l.pits += 1;
        l.pitStopUntil = null;
        l.pitServed = true;
        onPitStop("done");
      }
    }
    const control = racing && l.pitStopUntil === null;

    const gas = control && (keys.has("w") || keys.has("arrowup"));
    const brake = control && (keys.has("s") || keys.has("arrowdown"));
    const left = control && (keys.has("a") || keys.has("arrowleft"));
    const right = control && (keys.has("d") || keys.has("arrowright"));
    const handbrake = control && keys.has(" ");
    const wantNitro = control && keys.has("shift") && l.speed > 4 && !l.inPit && !flags.red;

    /* ---- drink (H) ---- */
    if (control && keys.has("h") && now - l.lastSipAt > 900 && l.bottle >= 10 && l.hydration < 99.5) {
      l.bottle -= 10;
      l.hydration = Math.min(100, l.hydration + 7);
      l.lastSipAt = now;
    }

    /* ---- grip from tyres + driver ---- */
    const c = COMPOUNDS[l.tyre];
    const avgWear = (l.wear[0] + l.wear[1] + l.wear[2] + l.wear[3]) / 4;
    const worst = Math.max(...l.wear);
    const wearGrip = worst >= 100 ? 0.55 : avgWear < 60 ? 1 - avgWear * 0.0012 : 0.928 - (avgWear - 60) * 0.008;
    const [lo, hi] = c.window;
    const outOfWindow = l.temp < lo ? lo - l.temp : l.temp > hi ? l.temp - hi : 0;
    const tempGrip = 1 - Math.min(0.18, outOfWindow * 0.006);
    l.grip = c.grip * wearGrip * tempGrip * car.grip;
    const hydFactor = l.hydration > 40 ? 1 : l.hydration > 15 ? 0.96 : 0.92;

    /* ---- nitro ---- */
    const nitro = wantNitro && l.nitroTank > 0.02;
    l.nitroTank = clamp(l.nitroTank + (nitro ? -0.32 : 0.09) * dt, 0, 1);
    l.nitro = nitro;

    /* ---- throttle / brake / limits ---- */
    let top = (nitro ? 64 : 46) * car.top * (0.9 + 0.1 * Math.min(l.grip, 1.1)) * hydFactor;
    if (l.offTrack) top = Math.min(top, 19);
    if (worst >= 100) top = Math.min(top, 20); // puncture
    if (l.inPit || flags.red) top = Math.min(top, pit.limit);

    l.throttle += ((gas ? 1 : 0) - l.throttle) * Math.min(1, dt * 10);
    l.braking = brake && l.speed > 1;
    const gearNow = Number(gearbox(l.speed).gear) || 0;
    if (gearNow > l.lastGear && l.lastGear > 0) l.shiftUntil = now + 110; // upshift: brief torque cut
    l.lastGear = gearNow;
    const shifting = now < l.shiftUntil ? 0.25 : 1;

    if (gas) l.speed += (nitro ? 30 : 19) * car.accel * shifting * Math.min(1, l.grip) * (1 - Math.max(l.speed, 0) / (top * 1.08)) * dt;
    else if (brake) l.speed -= (l.speed > 0 ? 34 * Math.min(1.05, l.grip) : 9) * dt;
    else l.speed *= Math.max(0, 1 - dt * 0.55);
    if (handbrake) l.speed *= Math.max(0, 1 - dt * 2.4);
    if (l.speed > top) l.speed = Math.max(top, l.speed - 28 * dt);
    if (l.inPit) l.speed = Math.min(l.speed, pit.limit); // pit limiter is a hard cap
    if (l.finishedAt !== null) l.speed *= Math.max(0, 1 - dt * 0.9);
    l.speed = clamp(l.speed, -10, 66);

    /* ---- steering (grip + dehydration wobble) ---- */
    if (l.hydration < 40 && now - l.jitterAt > 260) {
      const amp = ((40 - l.hydration) / 40) * 0.35;
      l.jitter = (Math.random() * 2 - 1) * amp;
      l.jitterAt = now;
    } else if (l.hydration >= 40) l.jitter = 0;
    const moving = Math.abs(l.speed) > 3 ? 1 : 0;
    const targetSteer = clamp((left ? 1 : 0) - (right ? 1 : 0) + l.jitter * moving, -1, 1);
    l.steering += (targetSteer - l.steering) * Math.min(1, dt * 9);
    const lowSpeed = Math.min(1, Math.abs(l.speed) / 5);
    const rate =
      (1.05 + Math.min(Math.abs(l.speed), 40) * 0.012) * (handbrake ? 1.45 : 1) * clamp(l.grip, 0.55, 1.15);
    l.yaw -= l.steering * rate * lowSpeed * dt * Math.sign(l.speed || 1);

    /* ---- move: the car's travel direction chases its heading. Less grip or
       handbrake = it lags behind and the car slides. ---- */
    if (l.speed < 0.5) {
      l.velYaw = l.yaw;
      l.slip = 0;
    } else {
      const slipAngle = Math.atan2(Math.sin(l.yaw - l.velYaw), Math.cos(l.yaw - l.velYaw));
      const catchUp = (handbrake ? 1.6 : 10) * clamp(l.grip, 0.5, 1.2) * (l.offTrack ? 0.55 : 1);
      l.velYaw += slipAngle * Math.min(1, dt * catchUp);
      l.slip = Math.min(1, Math.max(0, Math.abs(Math.sin(slipAngle)) - 0.1) * 4 * Math.min(l.speed / 15, 1));
      l.speed *= Math.max(0, 1 - l.slip * dt * 0.7); // sliding scrubs speed
    }
    l.x += Math.sin(l.velYaw) * l.speed * dt;
    l.z -= Math.cos(l.velYaw) * l.speed * dt;

    /* ---- track limits, walls and the pit lane ---- */
    let loc = locate(track, l.x, l.z, l.hint);
    l.hint = loc.index;
    const wall = track.halfWidth + track.runoff;
    const wallAt = wall - 1;
    const zone = inPitZone(track, loc.u);
    const gap = zone && inPitGap(track, loc.u);
    let minLat = -wallAt;
    let maxLat = wallAt;
    if (zone) {
      const outer = pitOuterAt(track, loc.u) + 1;
      if (l.inPit) {
        minLat = outer;
        if (!gap) maxLat = pit.inner - 1;
      } else if (gap) {
        minLat = Math.min(-wallAt, outer);
      }
    }
    if (loc.lateral < minLat || loc.lateral > maxLat) {
      const s = loc.sample;
      const target = clamp(loc.lateral, minLat, maxLat);
      const push = loc.lateral - target;
      l.x -= s.nx * push;
      l.z -= s.nz * push;
      if (now - l.lastWallAt > 400) {
        if (racing && Math.abs(l.speed) > 18 && !l.inPit) incident(loc.u); // big hit -> yellow flag
        const hit = Math.min(1, Math.abs(l.speed) / 40);
        l.impact = hit;
        l.shake = Math.max(l.shake, hit * 1.2);
        audio.current?.impact(hit);
        l.speed *= 0.62;
      } else l.speed *= Math.max(0, 1 - dt * 1.5);
      l.lastWallAt = now;
      const along = yawFor(s);
      const forward = Math.cos(l.yaw - along) >= 0 ? along : along + Math.PI;
      l.yaw += Math.atan2(Math.sin(forward - l.yaw), Math.cos(forward - l.yaw)) * 0.25;
      l.velYaw = l.yaw;
      loc = { ...loc, lateral: target };
    }

    l.inPit = zone && loc.lateral < -wall + 0.5;
    if (!l.inPit) l.pitServed = false;
    const edge = track.halfWidth + 1.3;
    const onPitTarmac = zone && loc.lateral < 0 && (gap || l.inPit);
    l.offTrack = Math.abs(loc.lateral) > edge && !onPitTarmac;

    /* ---- pit box: stop in the yellow box ---- */
    if (racing && l.inPit && !l.pitServed && l.pitStopUntil === null) {
      const d = Math.hypot(l.x - box.x, l.z - box.z);
      if (d < 4.5 && Math.abs(l.speed) < 2.5) {
        l.speed = 0;
        l.pitStopUntil = now + 3000;
        onPitStop("start");
      }
    }

    /* ---- bump other cars ---- */
    for (const r of remotesRef.current) {
      const dx = l.x - r.state.x;
      const dz = l.z - r.state.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 2.6) {
        const k = (2.6 - d) / d;
        l.x += dx * k * 0.6;
        l.z += dz * k * 0.6;
        l.speed *= 0.97;
      }
    }

    /* ---- tyres + hydration ---- */
    if (racing && l.pitStopUntil === null) {
      const v = Math.min(Math.abs(l.speed), 60) / 46;
      const st = Math.abs(l.steering);
      const load =
        0.25 + 0.75 * v + 1.6 * st * v + l.slip * 1.4 + (l.offTrack ? 0.6 : 0) + (handbrake && v > 0.1 ? 1.5 : 0) + (brake && l.speed > 5 ? 0.5 : 0);
      const base = c.wear * load * dt;
      const leftTurn = l.steering > 0 ? st : 0;
      const rightTurn = l.steering < 0 ? st : 0;
      // outside wheels work hardest in a corner; rears take the throttle
      const mult = [
        1 + 0.6 * st + 0.5 * rightTurn,
        1 + 0.6 * st + 0.5 * leftTurn,
        1 + (gas ? 0.4 : 0) + 0.3 * rightTurn,
        1 + (gas ? 0.4 : 0) + 0.3 * leftTurn,
      ];
      for (let i = 0; i < 4; i++) l.wear[i] = Math.min(100, l.wear[i] + base * mult[i]);
      const targetTemp = 55 + 55 * v + 35 * st * v + (handbrake ? 15 : 0) + (l.offTrack ? -8 : 0);
      l.temp += (targetTemp - l.temp) * Math.min(1, dt * 0.35);
      l.hydration = Math.max(0, l.hydration - heat * dt);
    }

    /* ---- laps ---- */
    const rel = fromStart(track, loc.u);
    if (l.rel > 0.8 && rel < 0.2) {
      l.lap += 1;
      if (l.lap >= 2) {
        const lapMs = now - l.lapStartAt;
        l.lastLapMs = lapMs;
        l.bestLapMs = l.bestLapMs === null ? lapMs : Math.min(l.bestLapMs, lapMs);
        l.lapStartAt = now;
      }
      onLap();
      if (l.lap > laps && l.finishedAt === null) {
        l.finishedAt = now;
        onFinish(l.bestLapMs, { penaltyMs: l.penaltyMs, pits: l.pits });
      }
    } else if (l.rel < 0.2 && rel > 0.8 && l.lap > 0) {
      l.lap -= 1; // reversed over the line
    }
    l.rel = rel;

    /* ---- stopped on track -> yellow flag ---- */
    // (ignore the first seconds after the start so a slow getaway isn't a "stopped car")
    if (racing && now - goAt > 8000 && !l.inPit && Math.abs(l.speed) < 2 && !flags.red) {
      if (l.stoppedSince === null) l.stoppedSince = now;
      else if (now - l.stoppedSince > 2500) incident(loc.u);
    } else l.stoppedSince = null;

    const s = loc.sample;
    const heading = Math.sin(l.yaw) * s.tx + -Math.cos(l.yaw) * s.tz;
    l.wrongWay = racing && l.speed > 6 && heading < -0.4;
    return nitro;
  };

  useFrame((_, rawDelta) => {
    // Fixed 120 Hz physics steps: same handling at 30 fps or 144 fps.
    const frame = Math.min(rawDelta, 0.25);
    const steps = Math.max(1, Math.ceil(frame / (1 / 120)));
    let nitro = false;
    for (let i = 0; i < steps; i++) nitro = step(frame / steps);
    const dt = Math.min(rawDelta, 0.05);
    const l = localRef.current;
    const now = Date.now();

    // network
    if (now - lastSend.current > 50) {
      lastSend.current = now;
      onSend({
        x: l.x,
        z: l.z,
        yaw: l.yaw,
        speed: clamp(l.speed, -119, 119),
        steering: clamp(l.steering, -1, 1),
        nitro: l.nitro,
        lap: Math.min(l.lap, laps + 1),
        progress: l.rel,
        pit: l.inPit,
        tyre: l.tyre,
      });
    }

    // sound
    audio.current?.update({
      rpm: gearbox(l.speed).rpm,
      throttle: l.throttle,
      slip: l.slip,
      speed: l.speed,
      nitro: l.nitro,
      offTrack: l.offTrack,
    });

    /* ---- cameras: 0 chase, 1 far chase, 2 bumper (press C) ---- */
    const fx = Math.sin(l.yaw);
    const fz = -Math.cos(l.yaw);
    const spd = Math.min(Math.abs(l.speed), 64);
    l.shake = Math.max(0, l.shake - dt * 2.2);
    const rumble = (l.offTrack && spd > 3 ? 0.06 : 0) + (spd / 64) * 0.012 + l.shake * 0.25;
    const jx = (Math.random() - 0.5) * rumble;
    const jy = (Math.random() - 0.5) * rumble;

    let desired: THREE.Vector3;
    let look: THREE.Vector3;
    let follow = 9;
    if (l.camMode === 2) {
      desired = new THREE.Vector3(l.x + fx * 0.4, Math.max(1.05, car.height * 0.72), l.z + fz * 0.4);
      look = new THREE.Vector3(l.x + fx * 30, 0.9, l.z + fz * 30);
      follow = 40;
    } else {
      const far = l.camMode === 1;
      const size = clamp(car.length / 4.6, 0.75, 1.25);
      const back = ((far ? 10.5 : 6.6) + spd * (far ? 0.05 : 0.035)) * size;
      const height = (far ? 3.9 : 2.25) + Math.max(0, car.height - 1.4) * 0.9;
      // swing the camera out when the car slides, so you see the drift
      const sx = Math.sin(l.velYaw);
      const sz = -Math.cos(l.velYaw);
      desired = new THREE.Vector3(l.x - (fx * 0.6 + sx * 0.4) * back, height, l.z - (fz * 0.6 + sz * 0.4) * back);
      look = new THREE.Vector3(l.x + fx * 6, 0.85, l.z + fz * 6);
    }
    if (!camInit.current) {
      camera.position.copy(desired);
      camLook.current.copy(look);
      camInit.current = true;
    }
    camera.position.lerp(desired, 1 - Math.exp(-dt * follow));
    camLook.current.lerp(look, 1 - Math.exp(-dt * (l.camMode === 2 ? 40 : 11)));
    camera.position.x += jx;
    camera.position.y += jy;
    camera.lookAt(camLook.current);
    // lean into corners
    camera.rotateZ(l.steering * (spd / 64) * (l.camMode === 2 ? 0.05 : 0.03));

    const cam = camera as THREE.PerspectiveCamera;
    const fov = (l.camMode === 2 ? 68 : 58) + (nitro ? 9 : 0) + spd * 0.2 + l.shake * 4;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
  });

  return null;
}

function Sky({ timeOfDay, focus }: { timeOfDay: RaceInfo["timeOfDay"]; focus: () => { x: number; z: number } }) {
  const night = timeOfDay === "night";
  const tex = useSurfaceTextures(night);
  return (
    <>
      <Atmosphere timeOfDay={timeOfDay} focus={focus} />
      {night && <ambientLight intensity={0.25} color="#8090c0" />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[90, -0.02, 30]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial map={tex.grass} roughness={1} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* HUD bits                                                            */
/* ------------------------------------------------------------------ */

function Minimap({
  track,
  me,
  others,
}: {
  track: Track;
  me: { x: number; z: number; color: string };
  others: { id: string; x: number; z: number; color: string }[];
}) {
  const path = useMemo(() => minimapPath(track), [track]);
  const pitPath = useMemo(() => {
    const n = track.samples.length;
    const lat = (track.pit.inner + track.pit.outer) / 2;
    const parts: string[] = [];
    for (let i = 0; i < n; i += 2) {
      if (!inPitZone(track, i / n)) continue;
      const s = track.samples[i];
      const off = Math.max(lat, pitOuterAt(track, i / n) / 2);
      parts.push(`${parts.length ? "L" : "M"}${(s.x + s.nx * off).toFixed(1)} ${(s.z + s.nz * off).toFixed(1)}`);
    }
    return parts.join(" ");
  }, [track]);
  const b = track.bounds;
  const pad = 14;
  const start = sampleAt(track, track.startU);
  return (
    <svg
      className="lrr-map"
      viewBox={`${b.minX - pad} ${b.minZ - pad} ${b.maxX - b.minX + pad * 2} ${b.maxZ - b.minZ + pad * 2}`}
      aria-label="Track map"
    >
      <path d={path} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={14} strokeLinejoin="round" />
      <path d={path} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={3} strokeLinejoin="round" />
      <path d={pitPath} fill="none" stroke="#ffd400" strokeWidth={2} strokeDasharray="4 3" opacity={0.8} />
      <line
        x1={start.x + start.nx * 9}
        y1={start.z + start.nz * 9}
        x2={start.x - start.nx * 9}
        y2={start.z - start.nz * 9}
        stroke="#ff2a2a"
        strokeWidth={4}
      />
      {others.map((o) => (
        <circle key={o.id} cx={o.x} cy={o.z} r={6} fill={o.color} stroke="#000" strokeWidth={2} />
      ))}
      <circle cx={me.x} cy={me.z} r={9} fill={me.color} stroke="#fff" strokeWidth={3} />
    </svg>
  );
}

/** Speed streaks + vignette that grow with speed (and flash on hits / nitro). */
function SpeedFx({ read }: { read: () => Local }) {
  const streaks = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const l = readRef.current();
      const v = Math.abs(l.speed);
      const k = clamp((v - 22) / 34, 0, 1) * (l.camMode === 2 ? 1 : 0.75) + (l.nitro ? 0.35 : 0);
      if (streaks.current) {
        streaks.current.style.opacity = String(Math.min(1, k));
        streaks.current.style.transform = `scale(${1 + Math.random() * 0.03})`;
      }
      if (hit.current) hit.current.style.opacity = String(Math.min(0.8, l.shake * 0.7));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      <div className="lrr-vignette" aria-hidden="true" />
      <div ref={streaks} className="lrr-streaks" aria-hidden="true" />
      <div ref={hit} className="lrr-hitflash" aria-hidden="true" />
    </>
  );
}

const TOUCH_KEYS: { key: string; label: string; cls: string }[] = [
  { key: "a", label: "◀", cls: "lrr-touch-left" },
  { key: "d", label: "▶", cls: "lrr-touch-right" },
  { key: "s", label: "BRAKE", cls: "lrr-touch-brake" },
  { key: "shift", label: "NITRO", cls: "lrr-touch-nitro" },
  { key: "h", label: "💧", cls: "lrr-touch-drink" },
  { key: "w", label: "GAS", cls: "lrr-touch-gas" },
];

const wearColor = (w: number) => (w < 40 ? "#39ff9a" : w < 70 ? "#ffd400" : w < 90 ? "#ff7a1a" : "#ff2a2a");

function TyreWidget({ hud }: { hud: Hud }) {
  const c = COMPOUNDS[hud.tyre];
  const [lo, hi] = c.window;
  const tempState = hud.temp < lo ? "COLD" : hud.temp > hi ? "HOT" : "OK";
  const labels = ["FL", "FR", "RL", "RR"];
  return (
    <div className="lrr-tyres" aria-label="Tyre checker">
      <div className="lrr-tyres-head">
        <span>TYRES</span>
        <b style={{ color: c.color, borderColor: c.color }}>{hud.tyre}</b>
        <em>{c.name}</em>
      </div>
      <div className="lrr-tyres-car">
        {hud.wear.map((w, i) => (
          <div key={i} className={`lrr-tyre lrr-tyre--${i}`}>
            <i style={{ height: `${Math.max(4, 100 - w)}%`, background: wearColor(w) }} />
            <span>{labels[i]}</span>
            <strong style={{ color: wearColor(w) }}>{Math.round(100 - w)}%</strong>
          </div>
        ))}
        <div className="lrr-tyres-body" />
      </div>
      <div className="lrr-tyres-foot">
        <span className={`lrr-temp lrr-temp--${tempState.toLowerCase()}`}>
          🌡 {Math.round(hud.temp)}°C {tempState}
        </span>
        <span>GRIP {Math.round(hud.grip * 100)}%</span>
      </div>
    </div>
  );
}

function FlagBanner({ kind, title, sub }: { kind: "green" | "yellow" | "red" | "white" | "chequered"; title: string; sub?: string }) {
  return (
    <div className={`lrr-flag lrr-flag--${kind}`} role="status">
      <span className="lrr-flag-cloth" aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

export default function LANRaceScene({
  race,
  myId,
  remoteVehicles,
  results,
  flags,
  flagEvent,
  sendVehicleState,
  onFinish,
  onIncident,
  onExit,
}: LANRaceSceneProps) {
  const env: TrackEnvironment = race.trackEnvironment === "normal-road" ? "normal-road" : "f1-track";
  const track = useMemo(() => getTrack(env), [env]);
  const laps = race.laps ?? 5;
  const goAt = race.goAt ?? race.startedAt;
  const night = race.timeOfDay === "night";
  const heat = race.timeOfDay === "day" ? 0.5 : race.timeOfDay === "sunset" ? 0.42 : 0.34;

  const myIndex = Math.max(0, race.players.findIndex((p) => p.id === myId));
  const me = race.players[myIndex];
  const colorOf = (p: RacePlayer, i: number) => p.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length];
  const myColor = me ? colorOf(me, myIndex) : "#ff2a2a";
  const myCar = carSpec(me?.car);

  const localRef = useRef<Local>(null as unknown as Local);
  if (!localRef.current) {
    const slot = gridSlot(track, myIndex);
    const start = locate(track, slot.x, slot.z);
    const lateStart = Date.now() > goAt + 2000;
    localRef.current = {
      ...slot,
      speed: 0,
      steering: 0,
      nitro: false,
      hint: start.index,
      lap: 0,
      rel: fromStart(track, start.u),
      lapStartAt: lateStart ? Date.now() : goAt,
      bestLapMs: null,
      lastLapMs: null,
      nitroTank: 1,
      finishedAt: null,
      wrongWay: false,
      offTrack: false,
      lastWallAt: 0,
      tyre: "M",
      nextTyre: "H",
      wear: [0, 0, 0, 0],
      temp: 70,
      grip: 1,
      hydration: 100,
      bottle: 100,
      lastSipAt: 0,
      jitter: 0,
      jitterAt: 0,
      inPit: false,
      pitServed: false,
      pitStopUntil: null,
      pits: 0,
      penaltyMs: 0,
      stoppedSince: null,
      lastIncidentAt: 0,
      velYaw: slot.yaw,
      slip: 0,
      throttle: 0,
      braking: false,
      lastGear: 0,
      shiftUntil: 0,
      shake: 0,
      impact: 0,
      camMode: 0,
    };
  }

  const keysRef = useRef(new Set<string>());
  const audioRef = useRef<RaceAudio | null>(null);
  const [muted, setMuted] = useState(false);
  const [camName, setCamName] = useState("CHASE CAM");
  useEffect(() => {
    const audio = new RaceAudio();
    audioRef.current = audio;
    // browsers only allow sound after the player presses something
    const wake = () => audio.start();
    window.addEventListener("keydown", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.removeEventListener("keydown", wake);
      window.removeEventListener("pointerdown", wake);
      audio.dispose();
      audioRef.current = null;
    };
  }, []);
  const toggleMute = () =>
    setMuted((m) => {
      audioRef.current?.setMuted(!m);
      return !m;
    });
  const cycleCam = () => {
    const l = localRef.current;
    l.camMode = (l.camMode + 1) % 3;
    setCamName(["CHASE CAM", "FAR CAM", "BUMPER CAM"][l.camMode]);
    showFlash(["CHASE CAM", "FAR CAM", "BUMPER CAM"][l.camMode], "info", 900);
  };
  const remotes = useMemo(
    () => remoteVehicles.filter((r) => r.playerId !== myId && race.players.some((p) => p.id === r.playerId)),
    [remoteVehicles, myId, race.players]
  );
  const remotesRef = useRef(remotes);
  remotesRef.current = remotes;

  const flagsRef = useRef({ flags, event: flagEvent, finalLap: false });
  const toGoRef = useRef(1);
  flagsRef.current = { ...flagsRef.current, flags, event: flagEvent };

  const snapshot = (): Hud => {
    const l = localRef.current;
    const now = Date.now();
    return {
      speed: Math.round(Math.abs(l.speed) * 3.6),
      lap: l.lap,
      rel: l.rel,
      lapTime: l.finishedAt ? 0 : Math.max(0, now - (l.lap >= 1 || now >= goAt ? l.lapStartAt : now)),
      bestLapMs: l.bestLapMs,
      lastLapMs: l.lastLapMs,
      nitroTank: l.nitroTank,
      wrongWay: l.wrongWay,
      offTrack: l.offTrack,
      finished: l.finishedAt !== null,
      x: l.x,
      z: l.z,
      now,
      tyre: l.tyre,
      nextTyre: l.nextTyre,
      wear: [...l.wear] as Hud["wear"],
      temp: l.temp,
      grip: l.grip,
      hydration: l.hydration,
      bottle: l.bottle,
      inPit: l.inPit,
      pitStopLeft: l.pitStopUntil ? Math.max(0, l.pitStopUntil - now) : 0,
      pits: l.pits,
      penaltyMs: l.penaltyMs,
      sector: sectorOf(track, (l.rel + track.startU) % 1),
    };
  };

  const [hud, setHud] = useState<Hud>(snapshot);
  const cycleCamRef = useRef(() => {});
  const toggleMuteRef = useRef(() => {});
  const [flash, setFlash] = useState<{ text: string; kind: string } | null>(null);
  const [radio, setRadio] = useState<string | null>(null);
  const [whiteUntil, setWhiteUntil] = useState(0);
  const [isTouch] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches);
  const flashTimer = useRef<number | null>(null);
  const radioSaid = useRef(new Set<string>());

  const showFlash = (text: string, kind = "info", ms = 1800) => {
    setFlash({ text, kind });
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), ms);
  };
  const sayRadio = (id: string, text: string) => {
    if (radioSaid.current.has(id)) return;
    radioSaid.current.add(id);
    setRadio(text);
    window.setTimeout(() => setRadio((r) => (r === text ? null : r)), 4500);
  };

  // Debug: open the game with ?lan-debug to poke the car from the console (window.__lanLocal).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("lan-debug")) {
      (window as unknown as { __lanLocal?: Local; __lanTrack?: Track }).__lanLocal = localRef.current;
      (window as unknown as { __lanTrack?: Track }).__lanTrack = track;
    }
  }, [track]);

  // keyboard
  useEffect(() => {
    const isField = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
    const down = (e: KeyboardEvent) => {
      if (isField(e.target)) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "1" || k === "2" || k === "3") localRef.current.nextTyre = (["S", "M", "H"] as Compound[])[Number(k) - 1];
      if (k === "c" && !e.repeat) cycleCamRef.current();
      if (k === "m" && !e.repeat) toggleMuteRef.current();
      keysRef.current.add(k);
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const clear = () => keysRef.current.clear();
    window.addEventListener("keydown", down, { passive: false });
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);

  // HUD refresh (10 Hz is plenty for text)
  useEffect(() => {
    const t = window.setInterval(() => setHud(snapshot()), 100);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goAt, track]);

  // race engineer on the radio
  useEffect(() => {
    const worst = Math.max(...hud.wear);
    if (worst > 70 && !hud.inPit) sayRadio(`box-${hud.pits}`, "📻 Box, box! Tyres are going off, come in this lap.");
    if (hud.hydration < 40) sayRadio(`drink-${hud.pits}`, "📻 Drink some water! Hold H (or 💧). You're getting dehydrated.");
    if (hud.temp < COMPOUNDS[hud.tyre].window[0] - 15 && hud.speed > 60) sayRadio(`cold-${hud.pits}`, "📻 Tyres are cold. Careful in the corners.");
  }, [hud.wear, hud.hydration, hud.inPit, hud.pits, hud.temp, hud.tyre, hud.speed]);

  cycleCamRef.current = cycleCam;
  toggleMuteRef.current = toggleMute;

  const handleLap = () => {
    const l = localRef.current;
    if (l.lap > laps) return;
    if (l.lap === laps) {
      flagsRef.current.finalLap = true;
      setWhiteUntil(Date.now() + 4000);
    } else if (l.lap >= 2) showFlash(`LAP ${l.lap}`);
  };

  const handlePit = (phase: "start" | "done") => {
    if (phase === "start") showFlash("PIT STOP", "pit", 1200);
    else showFlash(`GO GO GO! ${COMPOUNDS[localRef.current.tyre].name}S FITTED`, "pit", 2000);
  };

  /* ---- start lights ---- */
  const toGo = goAt - hud.now;
  toGoRef.current = toGo;
  const lightsOn = toGo > 3500 ? 0 : toGo > 0 ? clamp(Math.floor((3500 - toGo) / 700) + 1, 1, 5) : 0;
  const showGo = toGo <= 0 && toGo > -1500;

  /* ---- standings ---- */
  const finishedPlace = new Map(results.filter((r) => r.timeMs != null).map((r) => [r.playerId, r.place]));
  const standings = race.players
    .map((p, i) => {
      const isMe = p.id === myId;
      const remote = remotes.find((r) => r.playerId === p.id)?.state;
      const lap = isMe ? hud.lap : remote?.lap ?? 0;
      const rel = isMe ? hud.rel : remote?.progress ?? 0.95;
      return {
        id: p.id,
        name: p.name,
        color: colorOf(p, i),
        isMe,
        score: lap + rel,
        lap,
        place: finishedPlace.get(p.id),
        pit: isMe ? hud.inPit : Boolean(remote?.pit),
        tyre: (isMe ? hud.tyre : remote?.tyre) ?? "M",
      };
    })
    .sort((a, b) => {
      if (a.place && b.place) return a.place - b.place;
      if (a.place) return -1;
      if (b.place) return 1;
      return b.score - a.score;
    });
  const myPos = Math.max(1, standings.findIndex((s) => s.isMe) + 1);
  const shownLap = clamp(hud.lap, 1, laps);
  const myResult = results.find((r) => r.playerId === myId && r.timeMs != null);

  /* ---- yellow flag: no overtaking (5 s penalty) ---- */
  const aheadRef = useRef<string[]>([]);
  useEffect(() => {
    const myIdx = standings.findIndex((s) => s.isMe);
    const aheadNow = standings.slice(0, myIdx).map((s) => s.id);
    const passed = aheadRef.current.filter((id) => !aheadNow.includes(id));
    aheadRef.current = aheadNow;
    if (!passed.length || toGo > 0 || hud.finished || flags.red) return;
    const underYellow = flags.yellow.includes(hud.sector);
    const realPass = passed.some((id) => {
      const s = standings.find((x) => x.id === id);
      return s && !s.pit && !s.place;
    });
    if (underYellow && realPass && !hud.inPit) {
      localRef.current.penaltyMs += 5000;
      showFlash("+5s PENALTY · OVERTAKING UNDER YELLOW", "penalty", 3000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPos]);

  /* ---- which flag to show ---- */
  const now = hud.now;
  const mySector = hud.sector;
  const nextSector = (mySector + 1) % 3;
  let banner: { kind: "green" | "yellow" | "red" | "white" | "chequered"; title: string; sub?: string } | null = null;
  if (hud.finished) banner = { kind: "chequered", title: "CHEQUERED FLAG", sub: "You've finished the race" };
  else if (flags.red) banner = { kind: "red", title: "RED FLAG", sub: "Race suspended. Slow down, 80 km/h max" };
  else if (flags.yellow.includes(mySector))
    banner = { kind: "yellow", title: `YELLOW FLAG · SECTOR ${mySector + 1}`, sub: "Incident ahead. Slow down, NO overtaking" };
  else if (flags.yellow.includes(nextSector))
    banner = { kind: "yellow", title: `YELLOW · SECTOR ${nextSector + 1} AHEAD`, sub: "Be ready to slow down" };
  else if (whiteUntil > now) banner = { kind: "white", title: "WHITE FLAG", sub: "Final lap!" };
  else if (flagEvent && flagEvent.kind === "green" && now - flagEvent.at < 3000)
    banner = { kind: "green", title: "GREEN FLAG", sub: flagEvent.text };
  else if (toGo <= 0 && toGo > -2500) banner = { kind: "green", title: "GREEN FLAG", sub: "Racing!" };

  const touch = (key: string, on: boolean) => {
    if (on) keysRef.current.add(key);
    else keysRef.current.delete(key);
  };
  const pickTyre = (c: Compound) => {
    localRef.current.nextTyre = c;
    setHud(snapshot());
  };

  const fmtPen = (ms?: number) => (ms ? ` +${Math.round(ms / 1000)}s` : "");

  /* ---- gauges read the car every frame ---- */
  const readGauges = useCallback((): GaugeState => {
    const l = localRef.current;
    const red = flagsRef.current.flags.red;
    return {
      speed: l.speed,
      nitro: l.nitro,
      nitroTank: l.nitroTank,
      hydration: l.hydration,
      bottle: l.bottle,
      inPit: l.inPit,
      limiter: l.inPit || (red && toGoRef.current <= 0),
    };
  }, []);

  /* ---- objective list (top-right) ---- */
  const worstWear = Math.max(...hud.wear);
  const objectives: Objective[] = [];
  objectives.push(
    toGo > 0
      ? { id: "grid", text: "Wait for the lights", state: "active" }
      : { id: "grid", text: "Get off the grid", state: "done" }
  );
  if (hud.finished) {
    objectives.push({ id: "main", text: `Finish ${laps} laps: ${myResult ? `P${myResult.place}` : "done"}`, state: "done" });
  } else {
    objectives.push({ id: "main", text: `Complete lap ${shownLap} of ${laps} · P${myPos}`, state: "active" });
  }
  if (!hud.finished) {
    if (flags.red) objectives.push({ id: "red", text: "RED FLAG: slow to 80 km/h", state: "danger" });
    if (flags.yellow.includes(hud.sector))
      objectives.push({ id: "yel", text: `Yellow flag S${hud.sector + 1}: no overtaking`, state: "warn" });
    if (whiteUntil > now || (hud.lap === laps && toGo <= 0)) objectives.push({ id: "white", text: "Final lap: bring it home", state: "info" });
    if (worstWear >= 100) objectives.push({ id: "punct", text: "Puncture! Box this lap", state: "danger" });
    else if (worstWear > 70) objectives.push({ id: "box", text: `Box, box: tyres at ${Math.round(100 - worstWear)}%`, state: "warn" });
    if (hud.hydration < 40) objectives.push({ id: "hyd", text: `Drink water: ${isTouch ? "tap 💧" : "hold H"}`, state: "warn" });
    if (hud.inPit)
      objectives.push({
        id: "pit",
        text: hud.pitStopLeft > 0 ? `Pit stop… ${(hud.pitStopLeft / 1000).toFixed(1)}s` : "Stop in the yellow box",
        state: "info",
      });
    if (radio && !objectives.some((o) => o.state === "warn")) objectives.push({ id: "radio", text: radio.replace("📻 ", ""), state: "warn" });
  }
  if (hud.penaltyMs > 0) objectives.push({ id: "pen", text: `Time penalty +${Math.round(hud.penaltyMs / 1000)}s`, state: "danger" });
  const objectiveTitle = hud.finished ? "Race complete!" : flags.red ? "Race suspended!" : myPos === 1 ? "Hold the lead!" : "Win the race!";

  return (
    <section className="lrr">
      <Canvas
        shadows="soft"
        dpr={[1, 1.75]}
        camera={{ position: [0, 8, 20], fov: 60, near: 0.1, far: 2200 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <Sky timeOfDay={race.timeOfDay} focus={() => localRef.current} />
        <TrackMesh track={track} env={env} night={night} playerCount={race.players.length} />
        <Gantry track={track} lightsOn={lightsOn} go={toGo <= 0} />
        <MarshalPosts track={track} flagsRef={flagsRef} />
        <Scenery track={track} env={env} night={night} />

        {race.players.map((p, i) => {
          if (p.id === myId) return null;
          const live = remotes.find((r) => r.playerId === p.id)?.state;
          const slot = gridSlot(track, i);
          return (
            <RemoteCar
              key={p.id}
              color={colorOf(p, i)}
              name={p.name}
              carId={p.car}
              state={live ?? { ...slot, speed: 0, steering: 0, nitro: false }}
            />
          );
        })}
        <LocalCar localRef={localRef} color={myColor} night={night} carId={me?.car} />

        <Driver
          track={track}
          localRef={localRef}
          keysRef={keysRef}
          remotesRef={remotesRef}
          flagsRef={flagsRef}
          goAt={goAt}
          laps={laps}
          heat={heat}
          car={myCar}
          onSend={sendVehicleState}
          onLap={handleLap}
          onFinish={onFinish}
          onIncident={onIncident}
          onPitStop={handlePit}
          audio={audioRef}
        />
      </Canvas>

      {/* top-left: position / lap / times */}
      <div className="lrr-hud lrr-hud--tl">
        <div className="lrr-pos">
          <span>POS</span>
          <strong>
            {myPos}
            <small>/{race.players.length}</small>
          </strong>
        </div>
        <div className="lrr-laps">
          <span>LAP</span>
          <strong>
            {hud.finished ? laps : shownLap}
            <small>/{laps}</small>
          </strong>
        </div>
        <dl className="lrr-times">
          <div>
            <dt>TIME</dt>
            <dd>{fmt(hud.finished ? null : toGo > 0 ? 0 : hud.lapTime)}</dd>
          </div>
          <div>
            <dt>LAST</dt>
            <dd>{fmt(hud.lastLapMs)}</dd>
          </div>
          <div>
            <dt>BEST</dt>
            <dd className="lrr-best">{fmt(hud.bestLapMs)}</dd>
          </div>
          {hud.penaltyMs > 0 && (
            <div>
              <dt>PENALTY</dt>
              <dd className="lrr-pen">+{Math.round(hud.penaltyMs / 1000)}s</dd>
            </div>
          )}
        </dl>
      </div>

      {/* left column: map + standings */}
      <div className="lrr-hud lrr-hud--lc">
        <Minimap
          track={track}
          me={{ x: hud.x, z: hud.z, color: myColor }}
          others={race.players.flatMap((p, i) => {
            if (p.id === myId) return [];
            const live = remotes.find((r) => r.playerId === p.id)?.state;
            const pos = live ?? gridSlot(track, i);
            return [{ id: p.id, x: pos.x, z: pos.z, color: colorOf(p, i) }];
          })}
        />
        <ol className="lrr-standings">
          {standings.map((s, i) => (
            <li key={s.id} className={s.isMe ? "is-me" : ""}>
              <b>{i + 1}</b>
              <i style={{ background: s.color }} />
              <span>{s.name}</span>
              <em>
                {s.pit ? <u>PIT</u> : null}
                <q style={{ color: COMPOUNDS[s.tyre as Compound]?.color }}>{s.tyre}</q>
                {s.place || s.lap > laps ? "🏁" : `L${clamp(s.lap, 1, laps)}`}
              </em>
            </li>
          ))}
        </ol>
      </div>

      {/* top-right: objectives + tyre checker */}
      <div className="lrr-hud lrr-hud--tr">
        <Objectives title={objectiveTitle} items={objectives} />
        <TyreWidget hud={hud} />
      </div>

      {/* gauges */}
      <div className="lrr-hud lrr-hud--gauge-l">
        <RpmGauge read={readGauges} />
      </div>
      <div className="lrr-hud lrr-hud--gauge-r">
        <SpeedGauge read={readGauges} />
      </div>

      <SpeedFx read={() => localRef.current} />

      <div className="lrr-tools">
        <button type="button" onClick={cycleCam} title="Change camera (C)">
          🎥 {camName}
        </button>
        <button type="button" onClick={toggleMute} title="Sound on/off (M)">
          {muted ? "🔇 SOUND OFF" : "🔊 SOUND ON"}
        </button>
      </div>

      <button type="button" className="lrr-exit" onClick={onExit}>
        ◀ LAN ROOM
      </button>

      {/* flags */}
      {banner && toGo <= 0 && <FlagBanner {...banner} />}

      {/* pit lane panel */}
      {hud.inPit && !hud.finished && (
        <div className="lrr-pit">
          <span className="lrr-pit-kicker">
            PIT LANE · 80 KM/H{hud.pits ? ` · STOPS ${hud.pits}` : ""}
          </span>
          {hud.pitStopLeft > 0 ? (
            <>
              <strong>PIT STOP {(hud.pitStopLeft / 1000).toFixed(1)}s</strong>
              <div className="lrr-pit-bar">
                <i style={{ width: `${100 - (hud.pitStopLeft / 3000) * 100}%` }} />
              </div>
              <small>Changing to {COMPOUNDS[hud.nextTyre].name}s · refilling drink</small>
            </>
          ) : (
            <>
              <strong>{localRef.current.pitServed ? "GO GO GO!" : "STOP IN THE YELLOW BOX"}</strong>
              <div className="lrr-pit-tyres">
                {(["S", "M", "H"] as Compound[]).map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    className={hud.nextTyre === c ? "is-on" : ""}
                    style={{ color: COMPOUNDS[c].color, borderColor: COMPOUNDS[c].color }}
                    onClick={() => pickTyre(c)}
                  >
                    {c}
                    <small>
                      {COMPOUNDS[c].name} · {i + 1}
                    </small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* centre messages */}
      {toGo > 0 && (
        <div className="lrr-center">
          <div className="lrr-lights">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={i < lightsOn ? "is-on" : ""} />
            ))}
          </div>
          <strong>{lightsOn === 0 ? "GET READY" : ""}</strong>
          <span>
            {track.name} · {laps} LAPS · START ON MEDIUMS
          </span>
          {!isTouch && (
            <small className="lrr-grid-keys">
              W/↑ GAS · S/↓ BRAKE · A/D STEER · SHIFT NITRO · SPACE HANDBRAKE · H DRINK · 1/2/3 PIT TYRES · C CAMERA · M SOUND
            </small>
          )}
        </div>
      )}
      {showGo && (
        <div className="lrr-center lrr-center--go">
          <strong>GO!</strong>
        </div>
      )}
      {flash && !hud.finished && (
        <div className={`lrr-flash lrr-flash--${flash.kind}`} key={flash.text}>
          {flash.text}
        </div>
      )}
      {hud.wrongWay && <div className="lrr-warn">⟲ WRONG WAY</div>}
      {!hud.wrongWay && hud.offTrack && toGo <= 0 && !hud.finished && <div className="lrr-warn lrr-warn--soft">OFF TRACK</div>}
      {Math.max(...hud.wear) >= 100 && !hud.finished && <div className="lrr-warn">💥 PUNCTURE · BOX NOW</div>}
      {hud.hydration < 15 && !hud.finished && <div className="lrr-dehydrated" aria-hidden="true" />}

      {/* results */}
      {hud.finished && (
        <div className="lrr-results">
          <span className="lrr-results-kicker">🏁 CHEQUERED FLAG</span>
          <h2>{myResult ? `${ordinal(myResult.place)} PLACE` : "FINISHED"}</h2>
          <table>
            <thead>
              <tr>
                <th>POS</th>
                <th>DRIVER</th>
                <th>TIME</th>
                <th>BEST LAP</th>
                <th>PITS</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s, i) => {
                const r = results.find((x) => x.playerId === s.id);
                return (
                  <tr key={s.id} className={s.isMe ? "is-me" : ""}>
                    <td>{i + 1}</td>
                    <td>
                      <i style={{ background: s.color }} />
                      {s.name}
                    </td>
                    <td>
                      {r?.timeMs != null ? fmt(r.timeMs) : "RACING…"}
                      {r?.penaltyMs ? <small className="lrr-pen">{fmtPen(r.penaltyMs)}</small> : null}
                    </td>
                    <td>{r?.bestLapMs != null ? fmt(r.bestLapMs) : "-"}</td>
                    <td>{r?.pits ?? (s.isMe ? hud.pits : "-")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p>Waiting for the others. Everyone goes back to the LAN room when the race ends.</p>
        </div>
      )}

      {isTouch && (
        <div className="lrr-touch">
          {TOUCH_KEYS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={t.cls}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                touch(t.key, true);
              }}
              onPointerUp={() => touch(t.key, false)}
              onPointerCancel={() => touch(t.key, false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
