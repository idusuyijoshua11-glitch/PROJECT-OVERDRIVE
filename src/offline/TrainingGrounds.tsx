"use client";

/* Project Overdrive · Offline Training Ground (premium build)
   Fully offline: no HDRI presets, no CDN textures, no web fonts. Everything is
   procedural except the local GLBs in /public/models, and the scene still runs
   with a stand-in driver and car if those files are missing. */

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MutableRefObject, ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Sky, Stars, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { Flag, Flame, Info, MapPin, MessageSquare, Moon, Sun, TriangleAlert, Wrench } from "lucide-react";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

/* ═══ 1. Assets ═════════════════════════════════════════════════════════ */

const CLIPS = ["idle", "walk", "run", "sit", "look", "clap"] as const;
type Clip = (typeof CLIPS)[number];
const DRIVER_URLS = CLIPS.map(n => `/models/racing-circuit-driver-${n}.glb`);
const CAR_URL = "/models/track-day-coupe.glb";

// NPCs: all share one 17-bone rig with in-place Idle / Walk / Run clips, real-world scale.
// The walk clip covers ~1.1 m/s at timeScale 1 (measured from the foot travel).
const npcUrl = (file: string) => `/models/${file}.glb`;
const NPC_WALK = 1.1;
const NPC_R = 0.34;

// Measured from the driver's sit clip
const SIT_HOLD = 1.67;
const SIT_STAND = 3.45;
const SIT_BACK = 0.38;
const SIT_HIP = 0.42;

const WALK = 2.1, RUN = 5.4;
const R = 0.38, H = 1.8, STEP = 0.62;
const CAR_LEN = 4.6;

// Palette (matches the Overdrive lobby): amber light work, racing red, near-black glass
const NEON = "#fbbf24";   // amber-400, the lobby accent
const MAGENTA = "#ff2d3d"; // lobby red: boost, tower trim, kerbs
const AMBER = "#fb923c";   // orange-400: warnings, kept apart from the accent
const ALERT = "#ff1f3d";
const OK = "#34d399";

/* ═══ 2. World primitives ═══════════════════════════════════════════════ */

type Rect = { x0: number; x1: number; z0: number; z1: number };
type Box = Rect & { y0: number; y1: number };
type Look = { color: string; glow?: boolean; metal?: boolean; glass?: boolean };
type Piece = Box & Look & { solid: boolean; hidden?: boolean };
type Seat = { x: number; z: number; top: number; yaw: number };
type Side = "n" | "s" | "e" | "w";
type Door = { side: Side; at: number; width: number; height: number; auto?: boolean };

const box = (cx: number, cz: number, w: number, d: number, y0: number, y1: number): Box => ({
  x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1,
});
const P = (b: Box, color: string, o: Partial<Piece> = {}): Piece => ({ ...b, color, solid: true, ...o });
const inRect = (r: Rect, x: number, z: number, pad = 0) =>
  x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

const WALL_T = 0.4;

function shell(r: Rect, h: number, doors: Door[], windows: { side: Side; y0: number; y1: number }[] = []) {
  const walls: Box[] = [];
  const glass: Box[] = [];
  const lines: Record<Side, [boolean, number, number, number]> = {
    s: [true, r.z0 + WALL_T / 2, r.x0, r.x1],
    n: [true, r.z1 - WALL_T / 2, r.x0, r.x1],
    w: [false, r.x0 + WALL_T / 2, r.z0, r.z1],
    e: [false, r.x1 - WALL_T / 2, r.z0, r.z1],
  };
  for (const side of Object.keys(lines) as Side[]) {
    const [alongX, c, a, b] = lines[side];
    const make = (p: number, q: number, y0: number, y1: number): Box =>
      alongX
        ? { x0: p, x1: q, z0: c - WALL_T / 2, z1: c + WALL_T / 2, y0, y1 }
        : { x0: c - WALL_T / 2, x1: c + WALL_T / 2, z0: p, z1: q, y0, y1 };
    const win = windows.find(w => w.side === side);
    const solid = (p: number, q: number) => {
      if (!win) { walls.push(make(p, q, 0, h)); return; }
      walls.push(make(p, q, 0, win.y0), make(p, q, win.y1, h));
      glass.push(make(p, q, win.y0, win.y1));
    };
    let cursor = a;
    for (const d of doors.filter(d => d.side === side).sort((p, q) => p.at - q.at)) {
      const g0 = d.at - d.width / 2, g1 = d.at + d.width / 2;
      if (g0 > cursor) solid(cursor, g0);
      walls.push(make(g0, g1, d.height, h));
      cursor = g1;
    }
    if (cursor < b) solid(cursor, b);
  }
  return { walls, glass };
}

/** Light strips wrapped round a building at the eaves and at the base. */
function trim(r: Rect, h: number, color = NEON): Piece[] {
  const o = { glow: true, solid: false }, t = 0.1;
  return [h - 0.32, 0.05].flatMap(y0 => {
    const y1 = y0 + 0.12;
    return [
      P({ x0: r.x0 - t, x1: r.x1 + t, z0: r.z0 - t, z1: r.z0, y0, y1 }, color, o),
      P({ x0: r.x0 - t, x1: r.x1 + t, z0: r.z1, z1: r.z1 + t, y0, y1 }, color, o),
      P({ x0: r.x0 - t, x1: r.x0, z0: r.z0, z1: r.z1, y0, y1 }, color, o),
      P({ x0: r.x1, x1: r.x1 + t, z0: r.z0, z1: r.z1, y0, y1 }, color, o),
    ];
  });
}

/** Water cooler: base unit plus a glowing jug. */
const cooler = (x: number, z: number): Piece[] => [
  P(box(x, z, 0.6, 0.6, 0, 1.1), "#d8dce3", { metal: true }),
  P(box(x, z, 0.42, 0.42, 1.1, 1.6), "#7fe6ff", { glass: true, solid: false }),
  P(box(x, z, 0.3, 0.3, 1.15, 1.45), "#38bdf8", { glow: true, solid: false }),
];

function stairs(x0: number, x1: number, z0: number, z1: number, rise: number, n: number): Box[] {
  const d = (x1 - x0) / n;
  return Array.from({ length: n }, (_, k) => ({
    x0: x0 + k * d, x1: x0 + (k + 1) * d, z0, z1, y0: 0, y1: (rise * (k + 1)) / n,
  }));
}

type Building = {
  id: string; name: string; rect: Rect; height: number;
  wall: string; roof: string; floor: string;
  doors: Door[]; walls: Box[]; glass: Box[];
  pieces: Piece[]; seats: Seat[]; upper?: number;
};

function building(b: Omit<Building, "walls" | "glass"> & { windows?: { side: Side; y0: number; y1: number }[] }): Building {
  return { ...b, ...shell(b.rect, b.height, b.doors, b.windows) };
}

/* ── Pit garage: two open bays, side door, strategy desk, water cooler ── */

const GARAGE_RECT: Rect = { x0: -102, x1: -76, z0: -16, z1: 4 };
const GARAGE_CARS = [
  { x: -87, z: -10, color: "#e0115f" },
  { x: -87, z: -2, color: "#e8ecf2" },
];
const GARAGE_SEATS: Seat[] = [-7.2, -4.8].map(z => ({ x: -98.6, z, top: 0.55, yaw: -Math.PI / 2 }));

const GARAGE = building({
  id: "garage", name: "Pit garage",
  rect: GARAGE_RECT, height: 7,
  wall: "#17171a", roof: "#0c0c0e", floor: "#262c33",
  doors: [
    { side: "e", at: -10, width: 6.4, height: 5 },
    { side: "e", at: -2, width: 6.4, height: 5 },
    { side: "n", at: -88, width: 2.4, height: 3, auto: true },
  ],
  seats: GARAGE_SEATS,
  pieces: [
    ...GARAGE_CARS.map(c => P(box(c.x, c.z, 5.2, 2.3, 0, 1.1), "#000", { hidden: true })),
    P(box(-100.6, -6, 1.2, 5, 0, 0.9), "#1f1f23", { metal: true }),
    P(box(-101.3, -6, 0.1, 4.6, 1.2, 2.1), "#d97706", { glow: true, solid: false }),
    P(box(-101.7, -13, 0.1, 4, 3, 5), "#d97706", { glow: true, solid: false }),
    ...GARAGE_SEATS.map(s => P(box(s.x, s.z, 0.5, 0.5, 0, 0.55), "#2a2a2f")),
    ...[-96, -93, -90].flatMap(x => [
      P(box(x, -15, 1.8, 0.9, 0, 1.05), "#2a2a2f", { metal: true }),
      P(box(x, -15, 1.85, 0.95, 1.05, 1.12), MAGENTA, { glow: true, solid: false }),
    ]),
    ...[-80, -81.4].map(x => P(box(x, 2.9, 1.1, 1.1, 0, 1.3), "#15181c")),
    ...[-13.2, -6.8, -5.2, 1.2].map(z => P(box(-88, z, 20, 0.12, 0.03, 0.05), NEON, { glow: true, solid: false })),
    ...cooler(-79, -15),
    ...trim(GARAGE_RECT, 7),
  ],
});

/* ── Race control: two floors, stairs, glass control room over the pit lane ── */

const UP = 4.5;
const TOWER_RECT: Rect = { x0: -102, x1: -84, z0: 10, z1: 24 };
const TOWER_STEPS = stairs(-100.6, -93, 10.4, 12.6, UP, 15);
const TOWER_SEATS: Seat[] = [
  ...[-94.2, -91.8].flatMap(x => [
    { x, z: 17.7, top: 0.5, yaw: 0 },
    { x, z: 20.3, top: 0.5, yaw: Math.PI },
  ]),
  ...[13, 15.5, 18, 20.5].map(z => ({ x: -87, z, top: UP + 0.5, yaw: Math.PI / 2 })),
];

const TOWER = building({
  id: "tower", name: "Race control",
  rect: TOWER_RECT, height: 9, upper: UP,
  wall: "#1a1a1e", roof: "#0c0c0e", floor: "#3a424c",
  doors: [{ side: "e", at: 14, width: 3, height: 3, auto: true }],
  windows: [{ side: "e", y0: 5.4, y1: 8.3 }],
  seats: TOWER_SEATS,
  pieces: [
    P({ x0: -93, x1: -84.2, z0: 10.2, z1: 23.8, y0: UP - 0.3, y1: UP }, "#3a424c"),
    P({ x0: -101.8, x1: -93, z0: 12.6, z1: 23.8, y0: UP - 0.3, y1: UP }, "#3a424c"),
    ...TOWER_STEPS.map(s => P(s, "#2d2d32")),
    ...TOWER_STEPS.slice(3).map(s => P({ ...s, z0: 12.55, z1: 12.65, y0: s.y1 + 0.1, y1: s.y1 + 1 }, "#000", { hidden: true })),
    P({ x0: -101.8, x1: -93, z0: 12.55, z1: 12.65, y0: UP + 0.1, y1: UP + 1.1 }, "#7fb4d6", { glass: true }),
    P(box(-86.5, 19.5, 1, 3, 0, 1.1), "#1f1f23", { metal: true }),
    P(box(-93, 19, 4, 1.4, 0, 0.8), "#1f1f23", { metal: true }),
    P(box(-101.7, 19, 0.1, 3.6, 1.4, 3.2), "#d97706", { glow: true, solid: false }),
    ...TOWER_SEATS.filter(s => s.top < 1).map(s => P(box(s.x, s.z, 0.5, 0.5, 0, 0.5), "#2a2a2f")),
    P(box(-85.2, 17, 1, 11, UP, UP + 0.85), "#111114"),
    ...[13, 15.5, 18, 20.5].map(z => P(box(-85.5, z, 0.06, 1, UP + 1, UP + 1.6), "#d97706", { glow: true, solid: false })),
    ...TOWER_SEATS.filter(s => s.top > 1).flatMap(s => [
      P(box(s.x, s.z, 0.55, 0.55, UP, UP + 0.5), "#26262b"),
      P(box(s.x - 0.28, s.z, 0.08, 0.55, UP + 0.5, UP + 1.1), MAGENTA, { solid: false }),
    ]),
    P(box(-89, 22.8, 2, 0.7, UP, UP + 1.1), "#34343a", { metal: true }),
    ...trim(TOWER_RECT, 9, MAGENTA),
  ],
});

/* ── Fitness centre: training kit plus a water cooler ── */

const FITNESS_RECT: Rect = { x0: -102, x1: -80, z0: -40, z1: -24 };
const FITNESS_SEATS: Seat[] = [-95, -93].map(x => ({ x, z: -27, top: 0.45, yaw: Math.PI }));

const FITNESS = building({
  id: "fitness", name: "Fitness centre",
  rect: FITNESS_RECT, height: 6,
  wall: "#161619", roof: "#0c0c0e", floor: "#1b222a",
  doors: [{ side: "e", at: -32, width: 4, height: 3.2, auto: true }],
  seats: FITNESS_SEATS,
  pieces: [
    ...[-98, -95, -92].flatMap(x => [
      P(box(x, -37.6, 1, 2.2, 0, 0.3), "#151a20", { metal: true }),
      P(box(x, -39.1, 0.9, 0.15, 0, 1.4), "#34343a"),
    ]),
    ...[-35, -29].map(z => P(box(-100.6, z, 1, 3, 0, 1.8), "#aeb7c2", { metal: true })),
    P(box(-94, -27, 3, 0.7, 0, 0.45), "#2a2a2f"),
    P(box(-86, -38.5, 4, 0.8, 0, 0.9), "#34343a"),
    P(box(-91, -24.45, 20, 0.05, 4.4, 4.6), MAGENTA, { glow: true, solid: false }),
    ...cooler(-82.5, -25.2),
    ...trim(FITNESS_RECT, 6),
  ],
});

const BUILDINGS = [GARAGE, TOWER, FITNESS];

/* ── Grandstand (climbable tiers, sit anywhere) ── */

const STAND = { x0: 30, x1: 70, z0: 106, tiers: 8, depth: 1.4, rise: 0.5 };
const STAND_CX = (STAND.x0 + STAND.x1) / 2;
const tierZ = (k: number) => STAND.z0 + k * STAND.depth;
const tierTop = (k: number) => (k + 1) * STAND.rise;
const STAND_RECT: Rect = { x0: STAND.x0, x1: STAND.x1, z0: STAND.z0, z1: tierZ(STAND.tiers) };

const STAND_PIECES: Piece[] = [
  ...Array.from({ length: STAND.tiers }, (_, k) =>
    P({ x0: STAND.x0, x1: STAND.x1, z0: tierZ(k), z1: tierZ(k) + STAND.depth, y0: 0, y1: tierTop(k) }, "#2d2d32")),
  P({ x0: STAND.x0, x1: STAND.x1, z0: tierZ(STAND.tiers), z1: tierZ(STAND.tiers) + 0.5, y0: 0, y1: 8.8 }, "#111114"),
  ...[STAND.x0, STAND_CX, STAND.x1].map(x => P(box(x, STAND.z0 - 0.6, 0.5, 0.5, 0, 8.8), "#9ba5ae", { metal: true })),
  P(box(STAND_CX, STAND.z0 + 5, 42, 12.5, 8.8, 9.2), "#0c0c0e", { solid: false }),
  P(box(STAND_CX, STAND.z0 - 1.2, 42, 0.15, 8.7, 8.85), NEON, { glow: true, solid: false }),
];

const STAND_SEATS: Seat[] = [];
for (let k = 0; k < STAND.tiers; k++) {
  for (let x = STAND.x0 + 0.8; x < STAND.x1 - 0.5; x += 1.2) {
    if (Math.abs(x - STAND_CX) < 1.2) continue;
    STAND_SEATS.push({ x, z: tierZ(k) + 1.0, top: tierTop(k) + 0.42, yaw: Math.PI });
  }
}

/* ── Circuit: ~1.4 km. Main straight, T1, grandstand straight, long top run,
      fast sweeper, east chicane, long back straight, hairpin, infield esses,
      final corner. Runs clockwise seen from above. ── */

const TRACK_W = 14;
const MAIN_TRACK = [
  [-55, -45], [-55, 18], [-53, 54], [-42, 77], [-21, 90],        // main straight → T1
  [26, 95], [80, 95], [120, 88],                                 // grandstand straight
  [170, 104], [235, 124], [300, 118],                            // top run
  [352, 88], [365, 40],                                          // fast sweeper
  [350, 8], [364, -22], [352, -52],                              // east chicane
  [368, -100], [346, -150], [290, -172],                         // south-east bend
  [220, -170], [160, -164],                                      // back straight
  [126, -150], [116, -122], [130, -98],                          // hairpin
  [152, -70], [142, -38], [110, -24], [80, -34], [60, -52],      // infield esses
  [28, -62], [-3, -88], [-35, -94], [-53, -76],                  // final corner
];
const PIT_LANE = [[-71, -60], [-71, 48]];
const PIT_ZONE: Rect = { x0: -106, x1: -64, z0: -64, z1: 52 };
const WORLD = { x0: -170, x1: 430, z0: -240, z1: 180 };

const TRACK_LOOP = curve(MAIN_TRACK, true, 640);
const TRACK_PTS = TRACK_LOOP.slice(0, -1);
const TRACK_N = TRACK_PTS.length;
const PIT_PTS = curve(PIT_LANE, false, 24);
const START = TRACK_PTS[0];

let TRACK_LEN = 0;
const TRACK_S = TRACK_PTS.map((p, i) => (TRACK_LEN += i ? p.distanceTo(TRACK_PTS[i - 1]) : 0));
TRACK_LEN += TRACK_PTS[TRACK_N - 1].distanceTo(START);
const SECTOR_IDX = [1 / 3, 2 / 3].map(f => TRACK_S.findIndex(s => s >= TRACK_LEN * f));

function distToTrack(x: number, z: number) {
  let best = Infinity;
  for (const p of TRACK_PTS) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
  for (const p of PIT_PTS) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(best);
}

function tangentAt(i: number) {
  const a = TRACK_PTS[(i - 1 + TRACK_N) % TRACK_N], b = TRACK_PTS[(i + 1) % TRACK_N];
  return new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
}
function edgePoint(i: number, offset: number) {
  const p = TRACK_PTS[i], t = tangentAt(i);
  return { x: p.x - t.y * offset, z: p.z + t.x * offset };
}

const TURN = TRACK_PTS.map((_, i) => {
  const a = tangentAt((i - 4 + TRACK_N) % TRACK_N), b = tangentAt((i + 4) % TRACK_N);
  return Math.atan2(a.x * b.y - a.y * b.x, a.dot(b));
});
const CORNERS: { from: number; to: number }[] = [];
TURN.forEach((v, i) => {
  if (Math.abs(v) < 0.14) return;
  const last = CORNERS[CORNERS.length - 1];
  if (last && i - last.to <= 3) last.to = i;
  else CORNERS.push({ from: i, to: i });
});

// Barriers on the outside of every corner (skipped where they would sit on track)
const TYRES: { x: number; z: number; red: boolean }[] = [];
CORNERS.forEach(c => {
  for (let i = c.from - 2; i <= c.to + 2; i++) {
    const k = (i + TRACK_N) % TRACK_N;
    const e = edgePoint(k, -(Math.sign(TURN[k]) || 1) * (TRACK_W / 2 + 6));
    const prev = TYRES[TYRES.length - 1];
    if (inRect(PIT_ZONE, e.x, e.z) || (prev && Math.hypot(e.x - prev.x, e.z - prev.z) < 1)) continue;
    if (distToTrack(e.x, e.z) < TRACK_W / 2 + 3) continue;
    TYRES.push({ ...e, red: TYRES.length % 4 < 2 });
  }
});
const GANTRY_X = [-1, 1].map(s => START.x + s * (TRACK_W / 2 + 1.5));

function trackLocate(x: number, z: number, hint: number) {
  let best = hint, bestD = Infinity;
  const scan = (from: number, to: number) => {
    for (let j = from; j <= to; j++) {
      const k = (j + TRACK_N) % TRACK_N, p = TRACK_PTS[k];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
  };
  scan(hint - 30, hint + 30);
  if (bestD > 400) scan(0, TRACK_N - 1);
  return { i: best, d: Math.sqrt(bestD) };
}

/* ── Scenery placement is generated, so it never lands on the track ── */

const hash2 = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const clearOfStuff = (x: number, z: number, pad: number) =>
  !inRect(PIT_ZONE, x, z, pad) && !inRect(STAND_RECT, x, z, pad + 4) && distToTrack(x, z) > TRACK_W / 2 + pad;

const TREES: number[][] = [];
for (let x = WORLD.x0 + 10; x <= WORLD.x1 - 10; x += 22)
  for (let z = WORLD.z0 + 10; z <= WORLD.z1 - 10; z += 22) {
    if (hash2(x, z) > 0.42) continue;
    const tx = x + (hash2(z, x) - 0.5) * 14, tz = z + (hash2(x + 7, z - 3) - 0.5) * 14;
    if (clearOfStuff(tx, tz, 13)) TREES.push([tx, tz]);
  }

/* ── Floodlight towers: one every ~1/16 of the lap aimed at the racing line,
      plus towers over the pit yards and the grandstand ── */

type Flood = { x: number; z: number; tx: number; tz: number };
const FLOOD_H = 22;
const FLOODS: Flood[] = [];
for (let i = 0; i < TRACK_N; i += Math.floor(TRACK_N / 16)) {
  const e = edgePoint(i, (TURN[i] >= 0 ? 1 : -1) * (TRACK_W / 2 + 11));
  if (clearOfStuff(e.x, e.z, 5)) FLOODS.push({ x: e.x, z: e.z, tx: TRACK_PTS[i].x, tz: TRACK_PTS[i].z });
}
[
  { x: -108, z: -46, tx: -88, tz: -30 },   // fitness yard
  { x: -108, z: 30, tx: -90, tz: 18 },     // race control yard
  { x: -78, z: -52, tx: -72, tz: -30 },    // pit lane south
  { x: -78, z: 34, tx: -72, tz: 16 },      // pit lane north
  { x: 24, z: 121, tx: 40, tz: 97 },       // grandstand
  { x: 76, z: 121, tx: 60, tz: 97 },
].forEach(f => { if (distToTrack(f.x, f.z) > TRACK_W / 2 + 2 && !BUILDINGS.some(b => inRect(b.rect, f.x, f.z, 1))) FLOODS.push(f); });

/* ── NPCs: who stands where ── */

type NpcPose = "stand" | "sit" | "spectate";
type NpcDef = {
  id: string; file: string; name: string; role: string;
  x: number; z: number; y: number; yaw: number;
  pose: NpcPose; seat?: Seat;
  path?: number[][]; speed?: number;
  lines: (g: Game) => string[];
  tint: string;
};

const seatNear = (list: Seat[], x: number, z: number) =>
  list.reduce((a, s) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(a.x - x, a.z - z) ? s : a));
const avgTyre = (g: Game) => Math.round(g.car.tyres.reduce((a, b) => a + b, 0) / 4);

function seated(def: Omit<NpcDef, "x" | "z" | "y" | "yaw" | "pose">, seat: Seat, pose: NpcPose = "sit"): NpcDef {
  // Root goes a touch behind the seat centre so the thighs land on the seat
  return { ...def, seat, pose, yaw: seat.yaw, y: seat.top - 0.45, x: seat.x - Math.sin(seat.yaw) * 0.08, z: seat.z - Math.cos(seat.yaw) * 0.08 };
}
const stand = (def: Omit<NpcDef, "pose" | "y"> & { y?: number }): NpcDef => ({ y: 0, ...def, pose: "stand" });

const SCI_SEAT = seatNear(TOWER_SEATS.filter(s => s.top > 1), -87, 13);
const BIZ_SEAT = seatNear(FITNESS_SEATS, -93, -27);
const SPECTATOR_FILES = [
  ["grandmother-in-knitted-shawl", "#b45f87"], ["grandmother-with-glasses", "#8d7bd1"],
  ["older-woman-in-floral-dress", "#d17b7b"], ["older-man-in-overcoat", "#7b8fa6"],
] as const;
const SPECTATOR_SEATS = [[38, 1], [36.8, 3], [47.6, 2], [55, 2], [42.8, 4], [60.2, 1], [33.2, 5], [64, 6]]
  .map(([x, k]) => seatNear(STAND_SEATS, x, tierZ(k) + 1));
const CHEERS = ["Go on!", "What a lap!", "Brilliant!", "Faster!", "Lovely line through there."];

const NPCS: NpcDef[] = [
  stand({
    id: "mechanic", file: "mechanic", name: "Mechanic", role: "Pit crew", tint: "#e0115f",
    x: -85.5, z: -6, yaw: Math.PI,
    lines: g => [
      `Your tyres are at ${avgTyre(g)}%. Park inside the garage and we'll change them.`,
      `Nitro's at ${Math.round(g.car.nitro)}%. Stop in a bay and we'll refill it and swap your drinks bottle.`,
      "Easy on the handbrake. It eats the rears.",
    ],
  }),
  stand({
    id: "builder", file: "construction-worker", name: "Fabricator", role: "Pit crew", tint: "#f59e0b",
    x: -93, z: -13.7, yaw: Math.PI,
    lines: () => ["New aero bits are on the cart. Don't touch, the paint's wet.", "If you clip the tyre wall, I'm the one rebuilding the front wing."],
  }),
  stand({
    id: "crew", file: "tank-crewman", name: "Tyre fitter", role: "Pit crew", tint: "#5b6b3a",
    x: -82.8, z: 2.6, yaw: Math.PI / 2,
    lines: g => [g.car.tyres.some(t => t <= 0) ? "You've got a puncture. Get it in a bay, quickly." : "Fresh sets stacked and warm. Just stop in the bay.", "Rears go first if you lean on the nitro."],
  }),
  stand({
    id: "engineer", file: "combat-engineer", name: "Systems engineer", role: "Race control", tint: "#4b5563",
    x: -99.5, z: 19, yaw: -Math.PI / 2,
    lines: () => ["Timing loops are live. Sectors show purple when you beat your best.", "The flag desk is upstairs. Press E there to change the flag."],
  }),
  seated({
    id: "scientist", file: "scientist", name: "Data scientist", role: "Race control", tint: "#e5e7eb",
    lines: g => [
      g.lap.best ? `Best lap so far is ${fmt(g.lap.best.time)}. I think there's more in sector 2.` : "No timed laps yet. Cross the start line and I'll start logging.",
      "Track limits are monitored. Four wheels off and the lap is gone.",
    ],
  }, SCI_SEAT),
  stand({
    id: "guard", file: "security-guard", name: "Security", role: "Paddock gate", tint: "#1f2937",
    x: -82.6, z: 16.8, yaw: Math.PI / 2,
    lines: () => ["Paddock's restricted. You're on the list, go ahead.", "Keep it slow in the pit lane, please."],
  }),
  stand({
    id: "soldier", file: "soldier", name: "Marshal", role: "Perimeter patrol", tint: "#3f4f2f",
    x: -104, z: -44, yaw: 0, path: [[-104, -44], [-104, 28], [-80, 28]], speed: 1.15,
    lines: () => ["Perimeter's clear.", "If you spin, stay in the car until it's safe."],
  }),
  stand({
    id: "phone", file: "man-walking-with-phone", name: "Team manager", role: "On the phone", tint: "#2563eb",
    x: -100, z: 7, yaw: Math.PI / 2, path: [[-100, 7], [-79, 7]], speed: 1.0,
    lines: () => ["Sorry, I'm on with the sponsors. Give me two minutes.", "They want a quicker lap for the brochure. No pressure."],
  }),
  stand({
    id: "tracksuit", file: "grandpa-in-tracksuit", name: "Fitness coach", role: "Fitness centre", tint: "#dc2626",
    x: -97, z: -32.5, yaw: Math.PI / 2, path: [[-97, -32.5], [-85, -32.5]], speed: 1.3,
    lines: g => [g.driver.hydration < 60 ? "You look dry. The cooler's by the door." : "Hydration's good. Keep it there.", "Forty years of laps and I still warm up properly."],
  }),
  seated({
    id: "business", file: "business-woman", name: "Team principal", role: "Fitness centre", tint: "#0f766e",
    lines: g => [g.lap.laps.length ? `${g.lap.laps.length} laps in. Let's see consistency now.` : "Go set a time. Then we can talk contracts.", "Nitro wins straights. Tyres win races."],
  }, BIZ_SEAT),
  stand({
    id: "host-f", file: "female-presenter", name: "Pit reporter", role: "Start line", tint: "#a855f7",
    x: -65, z: -41, yaw: Math.PI / 2,
    lines: g => [g.lap.lapNo ? `Lap ${g.lap.lapNo} on the board. How does the car feel?` : "Live from the start line. Get out there and I'll call your first lap.", "The crowd in the grandstand cheers when you come past."],
  }),
  stand({
    id: "host-m", file: "male-presenter", name: "Stadium host", role: "Main grandstand", tint: "#0ea5e9",
    x: 52, z: 104.2, yaw: 0,
    lines: g => [g.lap.best ? `Fastest lap of the session: ${fmt(g.lap.best.time)}!` : "Ladies and gentlemen, the session is about to begin!", "Make some noise when the car comes through!"],
  }),
  stand({
    id: "cane", file: "grandfather-with-cane", name: "Old racer", role: "Main grandstand", tint: "#78716c",
    x: 32, z: 104.4, yaw: Math.PI / 2, path: [[32, 104.4], [45, 104.4]], speed: 0.7,
    lines: () => ["I raced here in '71. No kerbs, no run-off, no fear.", "Brake later. I always did."],
  }),
  ...SPECTATOR_SEATS.map((s, i) => {
    const [file, tint] = SPECTATOR_FILES[i % SPECTATOR_FILES.length];
    return seated({
      id: `fan-${i}`, file, name: "Spectator", role: "Main grandstand", tint,
      lines: () => [CHEERS[i % CHEERS.length], CHEERS[(i + 2) % CHEERS.length]],
    }, s, "spectate");
  }),
];

const TAKEN = new Set(NPCS.map(n => n.seat).filter(Boolean));
const SEATS: Seat[] = [...BUILDINGS.flatMap(b => b.seats), ...STAND_SEATS].filter(s => !TAKEN.has(s));

type Interactable = { id: "telemetry" | "flag" | "water"; x: number; z: number; y: number; r: number; label: string };
const INTERACTABLES: Interactable[] = [
  { id: "telemetry", x: -99, z: -6, y: 0, r: 2.2, label: "Open telemetry" },
  { id: "flag", x: -89, z: 21.8, y: UP, r: 1.8, label: "Change track flag" },
  { id: "water", x: -79, z: -13.8, y: 0, r: 1.8, label: "Drink water" },
  { id: "water", x: -82.5, z: -26.4, y: 0, r: 1.8, label: "Drink water" },
];

const FLAGS = [
  { label: "Track clear", color: "#22c55e" },
  { label: "Caution", color: "#facc15" },
  { label: "Session stopped", color: "#ef4444" },
];

/* ═══ 3. Collision (spatial hash so lookups stay cheap) ═════════════════ */

const CELL = 6;
const grid = new Map<number, Box[]>();
const cellKey = (i: number, j: number) => i * 10007 + j;

function addCollider(b: Box) {
  for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
    for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
      const k = cellKey(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k)!.push(b);
    }
}

[
  ...BUILDINGS.flatMap(b => [...b.walls, ...b.glass, ...b.pieces.filter(p => p.solid)]),
  ...STAND_PIECES.filter(p => p.solid),
  ...TREES.map(([x, z]) => box(x, z, 0.9, 0.9, 0, 6)),
  ...FLOODS.map(f => box(f.x, f.z, 1, 1, 0, FLOOD_H)),
  ...TYRES.map(t => box(t.x, t.z, 0.9, 0.9, 0, 0.8)),
  ...GANTRY_X.map(x => box(x, START.z, 0.5, 0.5, 0, 7)),
].forEach(addCollider);

const scratch = new Set<Box>();
function nearby(x: number, z: number, r: number) {
  scratch.clear();
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++)
      grid.get(cellKey(i, j))?.forEach(b => scratch.add(b));
  return scratch;
}

function blocked(x: number, z: number, y: number, r = R, step = STEP, h = H) {
  for (const b of nearby(x, z, r))
    if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 > y + step && b.y0 < y + h) return true;
  return false;
}

function groundAt(x: number, z: number, y: number) {
  let g = 0;
  for (const b of nearby(x, z, 0))
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + STEP + 0.001 && b.y1 > g) g = b.y1;
  return g;
}

function pushOut(p: THREE.Vector3) {
  if (!blocked(p.x, p.z, p.y)) return;
  for (let r = 0.3; r <= 3; r += 0.3)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!blocked(x, z, p.y)) { p.x = x; p.z = z; return; }
    }
}

const carBlocked = (x: number, z: number, yaw: number) =>
  [-1.6, 0, 1.6].some(o => blocked(x + Math.sin(yaw) * o, z + Math.cos(yaw) * o, 0, 1.05, 0.2, 1.4));

function buildingAt(x: number, z: number) {
  return BUILDINGS.find(b => inRect(b.rect, x, z)) ?? null;
}

function nearestSeat(p: THREE.Vector3) {
  let best: Seat | null = null, bestD = 2.1 ** 2;
  for (const s of SEATS) {
    if (Math.abs(s.top - SIT_HIP - p.y) > 1.2) continue;
    const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

const nearInteractable = (p: THREE.Vector3) =>
  INTERACTABLES.find(i => Math.abs(i.y - p.y) < 2 && (i.x - p.x) ** 2 + (i.z - p.z) ** 2 < i.r ** 2) ?? null;

/** Any NPC whose body overlaps a circle of radius r at (x, z) on the same floor. */
function npcHit(g: Game, x: number, z: number, y: number, r: number) {
  for (const n of g.npcs)
    if (Math.abs(n.pos.y - y) < 1.5 && (n.pos.x - x) ** 2 + (n.pos.z - z) ** 2 < (r + NPC_R) ** 2) return true;
  return false;
}

function nearestNpc(g: Game, p: THREE.Vector3, range = 2.4) {
  let best: NpcLive | null = null, bestD = range ** 2;
  for (const n of g.npcs) {
    if (Math.abs(n.pos.y - p.y) > 1.5) continue;
    const d = (n.pos.x - p.x) ** 2 + (n.pos.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/* ═══ 4. Game state + input ═════════════════════════════════════════════ */

type PState = "free" | "emote" | "sitIn" | "seated" | "standing";
type Game = ReturnType<typeof createGame>;
const TYRE_NAMES = ["FL", "FR", "RL", "RR"];
const CAR_SPAWN = new THREE.Vector3(-71, 0, 16);

type NpcLive = {
  def: NpcDef; pos: THREE.Vector3; yaw: number;
  moving: boolean; leg: number; dir: 1 | -1; wait: number; talk: number; said: number;
};

function createGame() {
  return {
    npcs: NPCS.map((def): NpcLive => ({
      def, pos: new THREE.Vector3(def.x, def.y, def.z), yaw: def.yaw,
      moving: false, leg: 1, dir: 1, wait: 0, talk: 0, said: 0,
    })),
    talk: null as null | { name: string; role: string; text: string; t: number },
    crowd: 0,
    mode: "foot" as "foot" | "car",
    player: { pos: new THREE.Vector3(-70, 0, -6), facing: -Math.PI / 2, vy: 0, state: "free" as PState, t: 0, idle: 0 },
    car: {
      pos: CAR_SPAWN.clone(), yaw: 0, speed: 0, slip: 0, nitro: 100, boost: false,
      tyres: [100, 100, 100, 100], bottle: 100, service: false,
    },
    driver: { hydration: 100 },
    fx: { shake: 0, flash: 0 },
    cam: { yaw: Math.PI / 2, pitch: 0, zoom: 1 },
    focus: new THREE.Vector3(-70, 0, -6),
    lap: {
      clock: 0, idx: trackLocate(CAR_SPAWN.x, CAR_SPAWN.z, 0).i, running: false, start: 0, lapNo: 0,
      sector: 0, splits: [] as number[], valid: true, off: false,
      trace: new Float32Array(TRACK_N).fill(-1), bestTrace: null as Float32Array | null,
      laps: [] as Lap[], best: null as Lap | null, last: null as Lap | null,
      bestSectors: [Infinity, Infinity, Infinity],
    },
  };
}

type Lap = { no: number; time: number; sectors: number[]; valid: boolean };

function finishLap(L: Game["lap"], t: number) {
  const [a, b] = L.splits;
  const lap: Lap = { no: L.lapNo, time: t, sectors: [a, b - a, t - b], valid: L.valid };
  L.last = lap;
  L.laps = [lap, ...L.laps].slice(0, 8);
  if (!lap.valid) return;
  lap.sectors.forEach((s, k) => { L.bestSectors[k] = Math.min(L.bestSectors[k], s); });
  if (!L.best || t < L.best.time) { L.best = lap; L.bestTrace = L.trace.slice(); }
}

function updateLap(g: Game, dt: number) {
  const L = g.lap, c = g.car.pos;
  L.clock += dt;
  const prev = L.idx;
  const loc = trackLocate(c.x, c.z, prev);
  L.idx = loc.i;
  L.off = loc.d > TRACK_W / 2 + 0.8 && !inRect(PIT_ZONE, c.x, c.z);
  const wrapped = prev > TRACK_N * 0.9 && loc.i < TRACK_N * 0.1;

  if (L.running) {
    const t = L.clock - L.start;
    if (L.off) L.valid = false;
    if (L.trace[loc.i] < 0) L.trace[loc.i] = t;
    const mark = SECTOR_IDX[L.sector];
    if (L.sector < 2 && prev < mark && loc.i >= mark && loc.i - prev < 40) { L.splits.push(t); L.sector++; }
    if (wrapped && L.sector === 2) finishLap(L, t);
  }
  if (wrapped) {
    Object.assign(L, { running: true, start: L.clock, sector: 0, splits: [], valid: true, lapNo: L.lapNo + 1 });
    L.trace.fill(-1);
  }
}

const held = new Set<string>();
const any = (...codes: string[]) => codes.some(c => held.has(c));

type Rig = {
  model: THREE.Object3D;
  update(dt: number): void;
  play(n: Clip, fade?: number): void;
  done(): boolean;
  sitHold(): void;
  sitRise(): void;
  riseTime: number;
};

function toggleSit(g: Game, rig: Rig | null) {
  const pl = g.player;
  if (pl.state === "seated") { pl.state = "standing"; pl.t = 0; rig?.sitRise(); return; }
  if (pl.state !== "free" && pl.state !== "emote") return;
  const s = nearestSeat(pl.pos);
  if (!s) return;
  pl.pos.set(s.x + Math.sin(s.yaw) * SIT_BACK, s.top - SIT_HIP, s.z + Math.cos(s.yaw) * SIT_BACK);
  pl.facing = s.yaw; pl.vy = 0; pl.state = "sitIn"; pl.t = 0;
  rig?.play("sit", 0.15);
}

function interact(g: Game, use: (id: Interactable["id"]) => void) {
  const pl = g.player, car = g.car;
  if (g.mode === "car") {
    if (Math.abs(car.speed) > 3) return;
    for (const side of [1, -1]) {
      const x = car.pos.x - Math.cos(car.yaw) * 2.2 * side;
      const z = car.pos.z + Math.sin(car.yaw) * 2.2 * side;
      if (!blocked(x, z, 0)) { pl.pos.set(x, 0, z); break; }
    }
    pl.facing = car.yaw; pl.state = "free";
    g.cam.yaw = car.yaw + Math.PI;
    g.mode = "foot";
    return;
  }
  if ((pl.state === "free" || pl.state === "emote") && pl.pos.distanceTo(car.pos) < 3.2) {
    g.mode = "car"; car.speed = 0; car.slip = 0;
    return;
  }
  const item = nearInteractable(pl.pos);
  if (item) { use(item.id); return; }
  const npc = nearestNpc(g, pl.pos);
  if (npc) {
    const lines = npc.def.lines(g);
    g.talk = { name: npc.def.name, role: npc.def.role, text: lines[npc.said++ % lines.length], t: 6 };
    npc.talk = 6;
  }
}

const turnToward = (from: number, to: number, rate: number, dt: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-rate * dt));

/** Patrol paths (ping-pong with a pause at each end), stepping aside for the car,
    and turning to face the player when they walk up or talk. */
function updateNpcs(g: Game, dt: number) {
  const p = g.player.pos, foot = g.mode === "foot";
  for (const n of g.npcs) {
    const d = n.def;
    n.talk = Math.max(0, n.talk - dt);
    n.moving = false;
    const dx = p.x - n.pos.x, dz = p.z - n.pos.z;
    const attend = foot && Math.abs(p.y - n.pos.y) < 1.5 && (n.talk > 0 || dx * dx + dz * dz < 2.4 ** 2);

    if (d.path && !attend && g.car.pos.distanceTo(n.pos) > 5) {
      if (n.wait > 0) n.wait -= dt;
      else {
        const [tx, tz] = d.path[n.leg];
        const ox = tx - n.pos.x, oz = tz - n.pos.z, dist = Math.hypot(ox, oz);
        if (dist < 0.1) {
          if (n.leg + n.dir < 0 || n.leg + n.dir >= d.path.length) { n.dir = n.dir === 1 ? -1 : 1; n.wait = 2.5; }
          n.leg += n.dir;
        } else {
          const step = Math.min(dist, (d.speed ?? NPC_WALK) * dt);
          const nx = n.pos.x + (ox / dist) * step, nz = n.pos.z + (oz / dist) * step;
          // Wait for the player rather than walking through them
          if ((nx - p.x) ** 2 + (nz - p.z) ** 2 > (R + NPC_R + 0.1) ** 2 || !foot) {
            n.pos.x = nx; n.pos.z = nz; n.moving = true;
          }
          n.yaw = turnToward(n.yaw, Math.atan2(ox, oz), 7, dt);
        }
      }
    }
    if (attend && d.pose === "stand") n.yaw = turnToward(n.yaw, Math.atan2(dx, dz), 5, dt);
  }

  // Grandstand crowd gets loud when the car blasts past
  const c = g.car, nearStand = Math.hypot(c.pos.x - STAND_CX, c.pos.z - 97) < 50 && Math.abs(c.speed) > 12;
  g.crowd = damp(g.crowd, nearStand ? 1 : 0, nearStand ? 3 : 0.8, dt);
  if (g.talk && (g.talk.t -= dt) <= 0) g.talk = null;
}

function playerHitsCar(g: Game, x: number, z: number) {
  const c = g.car, dx = x - c.pos.x, dz = z - c.pos.z;
  const lx = dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw);
  const lz = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw);
  return Math.abs(lx) < 1.1 + R && Math.abs(lz) < CAR_LEN / 2 + R;
}

/* ═══ 5. Simulation ═════════════════════════════════════════════════════ */

const damp = THREE.MathUtils.damp;
const clamp = THREE.MathUtils.clamp;

function updateCar(g: Game, dt: number) {
  const c = g.car, d = g.driver;
  c.boost = false;
  c.service = false;
  if (g.mode !== "car") {
    c.speed = damp(c.speed, 0, 3, dt);
    return;
  }
  const throttle = any("KeyW", "ArrowUp");
  const brake = any("KeyS", "ArrowDown");
  const steer = Number(any("KeyD", "ArrowRight")) - Number(any("KeyA", "ArrowLeft"));
  const hand = held.has("Space");
  const nitroOn = any("ShiftLeft", "ShiftRight") && throttle && c.nitro > 0 && !hand;
  c.boost = nitroOn;

  // Worn tyres cost top speed and steering; a flat caps speed and pulls the car
  const grip = (c.tyres[0] + c.tyres[1] + c.tyres[2] + c.tyres[3]) / 400;
  const flat = c.tyres.map(t => t <= 0);
  const pull = Number(flat[0]) + Number(flat[2]) - Number(flat[1]) - Number(flat[3]);
  let top = (nitroOn ? 62 : 54) * (0.85 + 0.15 * grip);
  if (flat.some(Boolean)) top = Math.min(top, 24);

  if (throttle) c.speed = Math.min(top, c.speed + (nitroOn ? 24 : 16) * (1 - (0.65 * c.speed) / top) * dt);
  else if (brake) c.speed = c.speed > 0.5 ? Math.max(0, c.speed - 32 * dt) : Math.max(-10, c.speed - 8 * dt);
  else c.speed = damp(c.speed, 0, 0.6, dt);
  if (c.speed > top) c.speed = damp(c.speed, top, 2, dt);
  if (hand) c.speed = damp(c.speed, 0, 0.9, dt);
  if (g.lap.off && c.speed > 18) c.speed = damp(c.speed, 18, 1.6, dt);
  c.nitro = clamp(c.nitro + (nitroOn ? -25 : 6) * dt, 0, 100);

  const v = Math.abs(c.speed);
  const ratio = clamp(v / 8, 0, 1);
  const dir = c.speed < -0.2 ? -1 : 1;
  const highSpeedDamp = 1 - 0.5 * clamp(v / 60, 0, 1);
  const dehydrated = clamp((25 - d.hydration) / 25, 0, 1);
  const steerGain = 2.1 * (0.55 + 0.45 * grip) * (1 - dehydrated * 0.25);
  c.yaw -= steer * steerGain * ratio * highSpeedDamp * (hand ? 1.4 : 1) * dir * dt;
  c.yaw += (pull * 0.35 + Math.sin(g.lap.clock * 5.3) * 0.18 * dehydrated) * ratio * dt;

  if (hand && v > 6) c.slip += steer * 10 * ratio * dir * dt;
  if (v > 20) c.slip += steer * (1 - grip) * 7 * ratio * dir * dt;
  c.slip = damp(c.slip, 0, hand ? 0.6 : 7, dt);

  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const rx = -fz, rz = fx;
  const nx = c.pos.x + (fx * c.speed + rx * c.slip) * dt;
  const nz = c.pos.z + (fz * c.speed + rz * c.slip) * dt;

  const hitsNpc = [-1.6, 0, 1.6].some(o => npcHit(g, nx + fx * o, nz + fz * o, 0, 1.05));
  if (carBlocked(nx, nz, c.yaw) || hitsNpc) {
    if (v > 6 && !hitsNpc) {
      (c.speed > 0 ? [0, 1] : [2, 3]).forEach(k => { c.tyres[k] = Math.max(0, c.tyres[k] - v * 1.1); });
      g.fx.shake = Math.min(1, g.fx.shake + v / 30);
      g.fx.flash = Math.min(1, v / 25);
    }
    c.speed *= -0.25;
    c.slip = 0;
  } else {
    c.pos.x = clamp(nx, WORLD.x0, WORLD.x1);
    c.pos.z = clamp(nz, WORLD.z0, WORLD.z1);
  }

  // Tyre wear: distance, cornering load on the outside pair, handbrake + nitro on the rears
  const load = Math.abs(steer) * ratio * (v / 40) ** 2 * 0.5;
  const outer = steer > 0 ? [0, 2] : [1, 3];
  for (let k = 0; k < 4; k++) {
    let w = v * 0.005;
    if (steer !== 0 && outer.includes(k)) w += load;
    if (k >= 2 && hand && v > 5) w += 1.2;
    if (k >= 2 && nitroOn) w += 0.15;
    c.tyres[k] = clamp(c.tyres[k] - w * dt, 0, 100);
  }

  // Driver hydration: drains with pace, topped up from the drinks bottle (hold H)
  if (held.has("KeyH") && c.bottle > 0 && d.hydration < 100) {
    c.bottle = Math.max(0, c.bottle - 12 * dt);
    d.hydration = Math.min(100, d.hydration + 9 * dt);
  }
  d.hydration = Math.max(0, d.hydration - (0.16 + (v / 60) * 0.3 + (nitroOn ? 0.2 : 0)) * dt);

  // Stop inside the pit garage and the crew services the car
  if (v < 1 && inRect(GARAGE.rect, c.pos.x, c.pos.z)) {
    c.service = true;
    for (let k = 0; k < 4; k++) c.tyres[k] = Math.min(100, c.tyres[k] + 30 * dt);
    c.nitro = Math.min(100, c.nitro + 30 * dt);
    c.bottle = Math.min(100, c.bottle + 40 * dt);
  }
}

function updatePlayer(g: Game, rig: Rig | null, dt: number) {
  const pl = g.player, p = pl.pos;
  if (g.mode !== "foot") return;

  const ix = Number(any("KeyD", "ArrowRight")) - Number(any("KeyA", "ArrowLeft"));
  const iz = Number(any("KeyW", "ArrowUp")) - Number(any("KeyS", "ArrowDown"));
  const hasInput = ix !== 0 || iz !== 0;

  if (pl.state === "sitIn") {
    pl.t += dt;
    if (pl.t >= SIT_HOLD) { pl.state = "seated"; rig?.sitHold(); }
  }
  if (pl.state === "seated" && hasInput) { pl.state = "standing"; pl.t = 0; rig?.sitRise(); }
  if (pl.state === "standing") {
    pl.t += dt;
    if (pl.t >= (rig?.riseTime ?? 1)) { pl.state = "free"; pushOut(p); rig?.play("idle"); }
  }
  if (pl.state === "emote" && (!rig || rig.done())) { pl.state = "free"; rig?.play("idle", 0.3); }

  let moving = false;
  const running = any("ShiftLeft", "ShiftRight");

  if ((pl.state === "free" || pl.state === "emote") && hasInput) {
    pl.state = "free";
    const s = Math.sin(g.cam.yaw), c = Math.cos(g.cam.yaw);
    let mx = -s * iz + c * ix, mz = -c * iz - s * ix;
    const len = Math.hypot(mx, mz);
    mx /= len; mz /= len;
    const v = (running ? RUN : WALK) * dt;

    const nx = p.x + mx * v;
    if (!blocked(nx, p.z, p.y) && !playerHitsCar(g, nx, p.z) && !npcHit(g, nx, p.z, p.y, R)) p.x = nx;
    const nz = p.z + mz * v;
    if (!blocked(p.x, nz, p.y) && !playerHitsCar(g, p.x, nz) && !npcHit(g, p.x, nz, p.y, R)) p.z = nz;

    const target = Math.atan2(mx, mz);
    const diff = Math.atan2(Math.sin(target - pl.facing), Math.cos(target - pl.facing));
    pl.facing += diff * (1 - Math.exp(-14 * dt));
    moving = true;
  }

  if (pl.state !== "sitIn" && pl.state !== "seated") {
    const ground = groundAt(p.x, p.z, p.y);
    if (ground > p.y + 0.001) {
      p.y = damp(p.y, ground, 26, dt);
      if (ground - p.y < 0.005) p.y = ground;
      pl.vy = 0;
    } else if (p.y > ground + 0.01) {
      pl.vy -= 24 * dt;
      p.y = Math.max(ground, p.y + pl.vy * dt);
      if (p.y === ground) pl.vy = 0;
    } else {
      p.y = ground; pl.vy = 0;
    }
  }

  g.driver.hydration = Math.max(0, g.driver.hydration - (moving ? (running ? 0.1 : 0.03) : 0.01) * dt);

  if (pl.state === "free") {
    if (moving) { pl.idle = 0; rig?.play(running ? "run" : "walk"); }
    else if ((pl.idle += dt) > 10) { pl.idle = 0; pl.state = "emote"; rig?.play("look", 0.3); }
    else rig?.play("idle");
  }
}

const camTarget = new THREE.Vector3();
const jitter = new THREE.Vector3();

function setFov(camera: THREE.PerspectiveCamera, fov: number, dt: number) {
  const next = damp(camera.fov, fov, 4, dt);
  if (Math.abs(next - camera.fov) > 0.01) { camera.fov = next; camera.updateProjectionMatrix(); }
}

function updateCamera(g: Game, camera: THREE.PerspectiveCamera, dt: number) {
  if (g.mode === "car") {
    const c = g.car, v = Math.abs(c.speed), ratio = clamp(v / 30, 0, 1);
    const dist = 7.5 + ratio * 2;
    camTarget.set(c.pos.x - Math.sin(c.yaw) * dist, c.pos.y + 3.2 + ratio * 0.5, c.pos.z - Math.cos(c.yaw) * dist);
    camera.position.lerp(camTarget, 1 - Math.exp(-4.5 * dt));
    const shake = g.fx.shake + clamp((v - 35) / 30, 0, 1) * 0.06;
    if (shake > 0.002)
      camera.position.add(jitter.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6, (Math.random() - 0.5) * shake));
    camera.lookAt(c.pos.x, c.pos.y + 1, c.pos.z);
    setFov(camera, 62 + clamp(v / 55, 0, 1) * 12 + (c.boost ? 6 : 0), dt);
    return;
  }
  const p = g.player.pos;
  const indoors = !!buildingAt(p.x, p.z);
  const dist = (indoors ? 4 : 6.5) * g.cam.zoom;
  const height = (indoors ? 2.2 : 3) + g.cam.pitch * 1.4;
  camTarget.set(p.x + Math.sin(g.cam.yaw) * dist, Math.max(0.5, p.y + height), p.z + Math.cos(g.cam.yaw) * dist);
  camera.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
  camera.lookAt(p.x, p.y + 1.3, p.z);
  setFov(camera, 62, dt);
}

type SectorChip = { bg: string; fg: string };
type RaceInfo = {
  running: boolean; lapNo: number; current: number; last: number | null; best: number | null;
  delta: number | null; off: boolean; sectors: SectorChip[];
  laps: { no: number; time: number; valid: boolean }[]; x: number; z: number;
};

type HudState = {
  mode: "foot" | "car"; location: string; prompts: { key: string; text: string }[];
  speed: number; gear: string; rpm: number; nitro: number; boost: boolean;
  tyres: number[]; hydration: number; bottle: number; service: boolean; impact: number;
  hydroEta: number | null; talk: { name: string; role: string; text: string } | null;
  race: RaceInfo;
};

function readRace(g: Game): RaceInfo {
  const L = g.lap;
  const t = L.running ? L.clock - L.start : 0;
  const ref = L.bestTrace?.[L.idx] ?? -1;
  const sectors = [0, 1, 2].map((k): SectorChip => {
    if (k >= L.splits.length)
      return L.running && k === L.sector ? { bg: "#24384a", fg: "#fff" } : { bg: "#121a24", fg: "rgba(255,255,255,.45)" };
    const s = L.splits[k] - (k ? L.splits[k - 1] : 0);
    if (!L.valid) return { bg: "#64748b", fg: "#fff" };
    if (s < L.bestSectors[k]) return { bg: "#a855f7", fg: "#fff" };
    if (L.last && s < L.last.sectors[k]) return { bg: "#22c55e", fg: "#000" };
    return { bg: "#eab308", fg: "#000" };
  });
  return {
    running: L.running, lapNo: L.lapNo, current: t,
    last: L.last?.time ?? null, best: L.best?.time ?? null,
    delta: L.running && ref >= 0 ? t - ref : null, off: L.off, sectors,
    laps: L.laps.map(({ no, time, valid }) => ({ no, time, valid })),
    x: g.car.pos.x, z: g.car.pos.z,
  };
}

function readHud(g: Game): HudState {
  const c = g.car, pl = g.player;
  const p = g.mode === "car" ? c.pos : pl.pos;
  const b = buildingAt(p.x, p.z);
  let location = b ? b.name : inRect(STAND_RECT, p.x, p.z) ? "Main grandstand" : "Circuit";
  if (b?.upper && pl.pos.y > b.upper - 0.5 && g.mode === "foot") location = `${b.name}, control room`;

  const prompts: HudState["prompts"] = [];
  if (g.mode === "car") {
    if (Math.abs(c.speed) < 3) prompts.push({ key: "E", text: "Exit car" });
    if (g.driver.hydration < 60 && c.bottle > 0) prompts.push({ key: "H", text: "Hold to drink" });
  } else {
    const item = nearInteractable(pl.pos);
    if (item) prompts.push({ key: "E", text: item.label });
    if ((pl.state === "free" || pl.state === "emote") && pl.pos.distanceTo(c.pos) < 3.2)
      prompts.push({ key: "E", text: "Get in car" });
    const npc = !item && nearestNpc(g, pl.pos);
    if (npc && !g.talk) prompts.push({ key: "E", text: `Talk to ${npc.def.name}` });
    if (pl.state === "seated") prompts.push({ key: "F", text: "Stand up" });
    else if (pl.state === "free" && nearestSeat(pl.pos)) prompts.push({ key: "F", text: "Sit down" });
  }

  // Seconds until the driver drops into "Thirsty" at the current pace (whole seconds, so the HUD doesn't thrash)
  const drain = g.mode === "car" ? 0.16 + (Math.abs(c.speed) / 60) * 0.3 + (c.boost ? 0.2 : 0) : 0.03;
  const hydroEta = g.driver.hydration > 25 ? Math.round((g.driver.hydration - 25) / drain) : null;

  const speed = Math.round(Math.abs(c.speed) * 3.6);
  const gearNo = Math.min(6, Math.floor(speed / 36) + 1);
  const gear = c.speed < -0.5 ? "R" : speed < 2 ? "N" : String(gearNo);
  const frac = gearNo === 6 ? Math.min(1, (speed - 180) / 45) : (speed % 36) / 36;
  const rpm = gear === "N" || gear === "R" ? 900 : Math.round(2600 + frac * 5600);
  return {
    mode: g.mode, location, prompts, speed, gear, rpm,
    nitro: Math.round(c.nitro), boost: c.boost,
    tyres: c.tyres.map(t => Math.round(t)), hydration: Math.round(g.driver.hydration),
    bottle: Math.round(c.bottle), service: c.service, impact: Math.round(g.fx.flash * 10) / 10,
    hydroEta, talk: g.talk && { name: g.talk.name, role: g.talk.role, text: g.talk.text },
    race: readRace(g),
  };
}

function GameLoop({
  game, rigRef, playerRef, carRef, activeRef, onHud,
}: {
  game: MutableRefObject<Game>;
  rigRef: MutableRefObject<Rig | null>;
  playerRef: MutableRefObject<THREE.Group | null>;
  carRef: MutableRefObject<THREE.Group | null>;
  activeRef: MutableRefObject<boolean>;
  onHud: (h: HudState) => void;
}) {
  const hudTimer = useRef(0);
  const lastHud = useRef("");

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = game.current;
    const rig = rigRef.current;
    rig?.update(dt);

    if (activeRef.current) {
      updateLap(g, dt);
      updateCar(g, dt);
      updatePlayer(g, rig, dt);
      updateNpcs(g, dt);
    }
    g.fx.shake = damp(g.fx.shake, 0, 4, dt);
    g.fx.flash = damp(g.fx.flash, 0, 3, dt);
    g.focus.copy(g.mode === "car" ? g.car.pos : g.player.pos);

    if (carRef.current) {
      carRef.current.position.copy(g.car.pos);
      carRef.current.rotation.y = g.car.yaw;
    }
    if (playerRef.current) {
      playerRef.current.visible = g.mode === "foot";
      playerRef.current.position.copy(g.player.pos);
      playerRef.current.rotation.y = g.player.facing;
    }
    updateCamera(g, camera as THREE.PerspectiveCamera, dt);

    if ((hudTimer.current += dt) > 0.066) {
      hudTimer.current = 0;
      const h = readHud(g);
      const sig = JSON.stringify(h);
      if (sig !== lastHud.current) { lastHud.current = sig; onHud(h); }
    }
  });
  return null;
}

/* ═══ 6. Driver + car visuals (GLB with procedural fallback) ════════════ */

class AssetBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn("[Overdrive] Asset missing, using stand-in:", e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function useRegisterRig(rig: Rig, rigRef: MutableRefObject<Rig | null>) {
  useLayoutEffect(() => {
    rigRef.current = rig;
    return () => { if (rigRef.current === rig) rigRef.current = null; };
  }, [rig, rigRef]);
}

function GltfDriver({ rigRef }: { rigRef: MutableRefObject<Rig | null> }) {
  const gltfs = useGLTF(DRIVER_URLS) as unknown as { scene: THREE.Group; animations: THREE.AnimationClip[] }[];

  const rig = useMemo<Rig>(() => {
    const model = cloneSkinned(gltfs[0].scene);
    model.traverse(o => {
      if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    const mixer = new THREE.AnimationMixer(model);
    const actions = Object.fromEntries(
      CLIPS.map((n, i) => [n, mixer.clipAction(gltfs[i].animations[0])])
    ) as Record<Clip, THREE.AnimationAction>;
    for (const n of ["sit", "look", "clap"] as Clip[]) {
      actions[n].setLoop(THREE.LoopOnce, 1);
      actions[n].clampWhenFinished = true;
    }
    actions.idle.play();
    let current: Clip = "idle";

    return {
      model,
      update: dt => mixer.update(dt),
      play(n, fade = 0.2) {
        if (n === current) return;
        actions[n].reset().setEffectiveWeight(1).fadeIn(fade).play();
        actions[current].fadeOut(fade);
        current = n;
      },
      done: () => !actions[current].isRunning(),
      sitHold() { actions.sit.time = SIT_HOLD; actions.sit.paused = true; },
      sitRise() { actions.sit.paused = false; actions.sit.time = SIT_STAND; },
      riseTime: actions.sit.getClip().duration - SIT_STAND,
    };
  }, [gltfs]);

  useRegisterRig(rig, rigRef);
  return <primitive object={rig.model} />;
}

function ProceduralDriver({ rigRef }: { rigRef: MutableRefObject<Rig | null> }) {
  const rig = useMemo<Rig>(() => {
    const model = new THREE.Group();
    const body = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: "#1b222c", roughness: 0.5 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.8, 6, 12), suit);
    torso.position.y = 0.95;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.58), new THREE.MeshBasicMaterial({ color: NEON }));
    stripe.position.y = 1.15;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: "#e8ecf2", roughness: 0.2, metalness: 0.3 }));
    helmet.position.y = 1.62;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: MAGENTA }));
    visor.position.set(0, 1.64, 0.17);
    body.add(torso, stripe, helmet, visor);
    body.traverse(o => { o.castShadow = true; });
    model.add(body);

    let current: Clip = "idle", t = 0, seated = 0, rising = false;
    return {
      model,
      update(dt) {
        t += dt;
        const target = current === "sit" && !rising ? 1 : 0;
        seated = damp(seated, target, 6, dt);
        const bob = current === "walk" ? Math.abs(Math.sin(t * 8)) * 0.05 : current === "run" ? Math.abs(Math.sin(t * 12)) * 0.09 : 0;
        body.position.y = bob - seated * 0.45;
      },
      play(n) { if (n !== current) { current = n; t = 0; rising = false; } },
      done: () => t > 2,
      sitHold() {},
      sitRise() { rising = true; },
      riseTime: 0.6,
    };
  }, []);

  useRegisterRig(rig, rigRef);
  return <primitive object={rig.model} />;
}

function GltfCar() {
  const { scene } = useGLTF(CAR_URL);
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
    });
    const bounds = new THREE.Box3().setFromObject(clone);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const s = CAR_LEN / Math.max(size.x, size.z, 0.001);
    clone.scale.setScalar(s);
    clone.position.set(-center.x * s, -bounds.min.y * s, -center.z * s);
    return clone;
  }, [scene]);
  return <primitive object={model} />;
}

function Wheel({ x, z, r }: { x: number; z: number; r: number }) {
  return (
    <mesh position={[x, r, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[r, r, 0.4, 20]} />
      <meshStandardMaterial color="#14171b" roughness={0.9} />
    </mesh>
  );
}

function ProceduralCoupe({ color = "#1d2733" }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[1.9, 0.55, CAR_LEN]} />
        <meshStandardMaterial color={color} roughness={0.25} metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.08, -0.3]} castShadow>
        <boxGeometry args={[1.6, 0.45, 2]} />
        <meshStandardMaterial color="#0a0f15" roughness={0.1} metalness={0.4} />
      </mesh>
      {[-0.65, 0.65].map(x => (
        <mesh key={x} position={[x, 0.68, CAR_LEN / 2 + 0.01]}>
          <boxGeometry args={[0.5, 0.06, 0.02]} />
          <meshBasicMaterial color="#fff7ed" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 0.72, -CAR_LEN / 2 - 0.01]}>
        <boxGeometry args={[1.7, 0.06, 0.02]} />
        <meshBasicMaterial color={ALERT} toneMapped={false} />
      </mesh>
      {[[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]].map(([x, z]) => (
        <Wheel key={`${x}${z}`} x={x} z={z} r={0.36} />
      ))}
    </group>
  );
}

/** Soft radial glow texture for underglow and light pools. */
function glowTexture() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot((x / (n - 1)) * 2 - 1, (y / (n - 1)) * 2 - 1);
      data.set([255, 255, 255, Math.round(clamp(1 - d, 0, 1) ** 2 * 255)], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

function Underglow() {
  const tex = useMemo(glowTexture, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
      <planeGeometry args={[3.4, CAR_LEN + 1.6]} />
      <meshBasicMaterial map={tex} color={NEON} transparent opacity={0.55} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function ShowCar({ x, z, color }: { x: number; z: number; color: string }) {
  const paint = <meshStandardMaterial color={color} roughness={0.25} metalness={0.5} />;
  const carbon = <meshStandardMaterial color="#111114" roughness={0.45} />;
  return (
    <group position={[x, 0.05, z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.3, 0]} castShadow><boxGeometry args={[0.9, 0.3, 3.4]} />{paint}</mesh>
      <mesh position={[0, 0.27, 2.2]} castShadow><boxGeometry args={[0.4, 0.22, 1.5]} />{paint}</mesh>
      <mesh position={[0, 0.65, -0.7]} castShadow><boxGeometry args={[0.5, 0.55, 1.5]} />{paint}</mesh>
      {[-1, 1].map(s => (
        <mesh key={s} position={[s * 0.7, 0.36, -0.1]} castShadow><boxGeometry args={[0.5, 0.34, 1.6]} />{carbon}</mesh>
      ))}
      <mesh position={[0, 0.14, 3]}><boxGeometry args={[2.1, 0.06, 0.5]} />{carbon}</mesh>
      <mesh position={[0, 1, -2]}><boxGeometry args={[1.5, 0.06, 0.45]} />{carbon}</mesh>
      <mesh position={[0, 1.04, -2]}><boxGeometry args={[1.5, 0.02, 0.05]} /><meshBasicMaterial color={NEON} toneMapped={false} /></mesh>
      <mesh position={[0, 0.7, -1.9]}><boxGeometry args={[0.08, 0.6, 0.2]} />{carbon}</mesh>
      <Wheel x={-0.95} z={1.5} r={0.33} />
      <Wheel x={0.95} z={1.5} r={0.33} />
      <Wheel x={-0.98} z={-1.35} r={0.36} />
      <Wheel x={0.98} z={-1.35} r={0.36} />
    </group>
  );
}

/* ── NPCs ── */

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _axis = new THREE.Vector3(), _w = new THREE.Vector3();

/** Rotate a bone so the segment towards `child` points along a world direction.
    The rig's bones have identity rest rotations, so the shortest arc is a clean pose. */
function aimBone(bone: THREE.Object3D, child: THREE.Object3D, worldDir: THREE.Vector3, weight = 1) {
  const parent = bone.parent!;
  parent.updateWorldMatrix(true, false);
  parent.getWorldQuaternion(_q).invert();
  _v.copy(worldDir).applyQuaternion(_q).normalize();
  _q2.setFromUnitVectors(_axis.copy(child.position).normalize(), _v);
  if (weight >= 1) bone.quaternion.copy(_q2); else bone.quaternion.slerp(_q2, weight);
}

type NpcRig = {
  model: THREE.Object3D;
  setMoving(m: boolean, speed: number): void;
  update(dt: number): void;
  pose(n: NpcLive, crowd: number, t: number): void;
};

function makeNpcRig(scene: THREE.Object3D, clips: THREE.AnimationClip[], seed: number): NpcRig {
  const model = cloneSkinned(scene);
  model.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  const mixer = new THREE.AnimationMixer(model);
  const clip = (name: string) => clips.find(c => c.name.toLowerCase() === name) ?? clips[0];
  const idle = mixer.clipAction(clip("idle"));
  const walk = mixer.clipAction(clip("walk"));
  idle.time = seed * idle.getClip().duration;
  idle.play();
  let moving = false;

  const bone = (n: string) => model.getObjectByName(n);
  const b = {
    hips: bone("Hips"),
    ulL: bone("UpperLeg_L"), llL: bone("LowerLeg_L"), ftL: bone("Foot_L"),
    ulR: bone("UpperLeg_R"), llR: bone("LowerLeg_R"), ftR: bone("Foot_R"),
    uaL: bone("UpperArm_L"), laL: bone("LowerArm_L"), hL: bone("Hand_L"),
    uaR: bone("UpperArm_R"), laR: bone("LowerArm_R"), hR: bone("Hand_R"),
  };
  const fwd = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  return {
    model,
    setMoving(m, speed) {
      walk.timeScale = Math.max(0.4, speed / NPC_WALK);
      if (m === moving) return;
      moving = m;
      const [a, z] = m ? [walk, idle] : [idle, walk];
      a.reset().setEffectiveWeight(1).fadeIn(0.25).play();
      z.fadeOut(0.25);
    },
    update: dt => mixer.update(dt),
    pose(n, crowd, t) {
      if (n.def.pose === "stand" || !b.hips) return;
      const yaw = n.yaw;
      fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
      // Hip joint sits just above the seat: root height follows the animated hips
      const legY = (b.hips.position.y) + (b.ulL?.position.y ?? -0.05);
      model.position.y = (n.def.seat?.top ?? 0.45) + 0.09 - legY - n.pos.y;
      const thigh = _w.copy(fwd).multiplyScalar(0.97).addScaledVector(up, -0.12);
      const shin = new THREE.Vector3().copy(fwd).multiplyScalar(0.22).addScaledVector(up, -0.97);
      for (const [ul, ll, ft] of [[b.ulL, b.llL, b.ftL], [b.ulR, b.llR, b.ftR]]) {
        if (!ul || !ll || !ft) continue;
        aimBone(ul, ll, thigh);
        aimBone(ll, ft, shin);
      }
      // Spectators throw their arms up when the car comes past
      const w = n.def.pose === "spectate" ? clamp(crowd * (0.75 + 0.25 * Math.sin(seed * 9)), 0, 1) : 0;
      if (w < 0.03) return;
      for (const [ua, la, h, ph] of [[b.uaL, b.laL, b.hL, 0], [b.uaR, b.laR, b.hR, 1.3]] as const) {
        if (!ua || !la || !h) continue;
        out.set(la.position.x, 0, la.position.z).normalize().applyQuaternion(model.parent!.quaternion);
        const wave = 0.3 + 0.18 * Math.sin(t * 9 + seed * 20 + ph);
        aimBone(ua, la, _w.copy(up).addScaledVector(out, wave), w);
        aimBone(la, h, _w.copy(up).addScaledVector(out, 0.1), w);
      }
    },
  };
}

const hashId = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h / 9973; };

/** Places a body from live NPC state, culls it when far away and throttles its animation. */
function useNpcFrame(n: NpcLive, game: MutableRefObject<Game>, group: MutableRefObject<THREE.Group | null>, rig: NpcRig | null) {
  const acc = useRef(0);
  const frame = useRef(0);
  useFrame(({ clock }, raw) => {
    const g = game.current, el = group.current;
    if (!el) return;
    const dist = Math.hypot(n.pos.x - g.focus.x, n.pos.z - g.focus.z);
    el.visible = dist < 170;
    if (!el.visible) return;
    el.position.copy(n.pos);
    el.rotation.y = n.yaw;
    if (!rig) return;
    acc.current += Math.min(raw, 0.05);
    const every = dist > 80 ? 4 : dist > 40 ? 2 : 1;
    if (++frame.current % every) return;
    rig.setMoving(n.moving, n.def.speed ?? NPC_WALK);
    rig.update(acc.current);
    acc.current = 0;
    rig.pose(n, g.crowd, clock.elapsedTime);
  });
}

function GltfNpc({ n, game }: { n: NpcLive; game: MutableRefObject<Game> }) {
  const gltf = useGLTF(npcUrl(n.def.file)) as unknown as { scene: THREE.Group; animations: THREE.AnimationClip[] };
  const rig = useMemo(() => makeNpcRig(gltf.scene, gltf.animations, hashId(n.def.id)), [gltf, n.def.id]);
  const group = useRef<THREE.Group>(null);
  useNpcFrame(n, game, group, rig);
  return <group ref={group}><primitive object={rig.model} /></group>;
}

/** Stand-in body when a GLB is missing: same placement, simple shapes. */
function ProceduralNpc({ n, game }: { n: NpcLive; game: MutableRefObject<Game> }) {
  const group = useRef<THREE.Group>(null);
  useNpcFrame(n, game, group, null);
  const sit = n.def.pose !== "stand";
  const base = sit ? (n.def.seat?.top ?? 0.45) - n.pos.y - 0.5 : 0;
  return (
    <group ref={group}>
      <mesh position={[0, base + 0.95, 0]} castShadow>
        <capsuleGeometry args={[0.24, sit ? 0.45 : 0.85, 4, 10]} />
        <meshStandardMaterial color={n.def.tint} roughness={0.6} />
      </mesh>
      <mesh position={[0, base + (sit ? 1.45 : 1.62), 0]} castShadow>
        <sphereGeometry args={[0.17, 14, 10]} />
        <meshStandardMaterial color="#d9b99b" roughness={0.7} />
      </mesh>
    </group>
  );
}

function Npcs({ game }: { game: MutableRefObject<Game> }) {
  return (
    <>
      {game.current.npcs.map(n => (
        <AssetBoundary key={n.def.id} fallback={<ProceduralNpc n={n} game={game} />}>
          <Suspense fallback={null}>
            <GltfNpc n={n} game={game} />
          </Suspense>
        </AssetBoundary>
      ))}
    </>
  );
}

/* ── Floodlights: instanced masts, lamp banks, light shafts and ground pools,
      plus a small pool of real spotlights that follows you round the circuit ── */

const SPOTS = 4;

function shaftTexture() {
  // Vertical alpha ramp: bright at the lamp (v = 1), fading towards the ground (v = 0)
  const n = 64, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = i / (n - 1), a = Math.round((0.15 + 0.85 * v ** 1.6) * 255);
    data.set([a, a, a, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, 1, n, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

function Floodlights({ focus, night }: { focus: THREE.Vector3; night: boolean }) {
  const mast = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const lamp = useRef<THREE.InstancedMesh>(null);
  const shaft = useRef<THREE.InstancedMesh>(null);
  const pool = useRef<THREE.InstancedMesh>(null);
  const spots = useRef<(THREE.SpotLight | null)[]>([]);
  const timer = useRef(1);

  const { glow, ramp, shaftGeo, targets, heads } = useMemo(() => {
    const shaftGeo = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0);
    const heads = FLOODS.map(f => {
      const yaw = Math.atan2(f.tx - f.x, f.tz - f.z);
      const along = Math.hypot(f.tx - f.x, f.tz - f.z);
      const pitch = Math.atan2(FLOOD_H, along);
      const pos = new THREE.Vector3(f.x + Math.sin(yaw) * 0.8, FLOOD_H, f.z + Math.cos(yaw) * 0.8);
      return { pos, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ")), aim: new THREE.Vector3(f.tx, 0, f.tz) };
    });
    return { glow: glowTexture(), ramp: shaftTexture(), shaftGeo, heads, targets: Array.from({ length: SPOTS }, () => new THREE.Object3D()) };
  }, []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0);
    FLOODS.forEach((f, i) => {
      const h = heads[i];
      mast.current!.setMatrixAt(i, m.compose(s.set(f.x, FLOOD_H / 2, f.z), q.identity(), new THREE.Vector3(1, 1, 1)));
      head.current!.setMatrixAt(i, m.compose(h.pos, h.quat, new THREE.Vector3(1, 1, 1)));
      const lampPos = h.pos.clone().add(new THREE.Vector3(0, 0, 0.3).applyQuaternion(h.quat));
      lamp.current!.setMatrixAt(i, m.compose(lampPos, h.quat, new THREE.Vector3(1, 1, 1)));
      const dir = h.aim.clone().sub(h.pos), len = dir.length();
      shaft.current!.setMatrixAt(i, m.compose(h.pos, q.setFromUnitVectors(down, dir.normalize()), new THREE.Vector3(len * 0.36, len, len * 0.36)));
      pool.current!.setMatrixAt(i, m.compose(new THREE.Vector3(h.aim.x, 0.15, h.aim.z), q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(30, 30, 1)));
    });
    for (const r of [mast, head, lamp, shaft, pool]) r.current!.instanceMatrix.needsUpdate = true;
  }, [heads]);

  // Re-home the real spotlights onto the towers nearest to whoever you're controlling
  useFrame((_, dt) => {
    if ((timer.current += dt) < 0.3) return;
    timer.current = 0;
    const order = heads
      .map((h, i) => ({ i, d: (h.aim.x - focus.x) ** 2 + (h.aim.z - focus.z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    spots.current.forEach((l, k) => {
      if (!l) return;
      const h = heads[order[k]?.i ?? 0];
      l.position.copy(h.pos);
      targets[k].position.copy(h.aim);
      targets[k].updateMatrixWorld();
    });
  });

  const n = FLOODS.length;
  return (
    <group>
      <instancedMesh ref={mast} args={[undefined, undefined, n]} castShadow>
        <cylinderGeometry args={[0.22, 0.42, FLOOD_H, 8]} />
        <meshStandardMaterial color="#3a424c" metalness={0.7} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, n]}>
        <boxGeometry args={[4.2, 2.2, 0.5]} />
        <meshStandardMaterial color="#1c1c20" metalness={0.6} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={lamp} args={[undefined, undefined, n]}>
        <boxGeometry args={[3.8, 1.8, 0.1]} />
        <meshBasicMaterial color={night ? "#fffaf0" : "#ffedd5"} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={shaft} args={[shaftGeo, undefined, n]} frustumCulled={false}>
        <meshBasicMaterial color="#ffe9c4" alphaMap={ramp} transparent opacity={night ? 0.16 : 0.05}
          blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={pool} args={[undefined, undefined, n]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={glow} color="#fff1d6" transparent opacity={night ? 0.42 : 0.14}
          blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      {heads.map((h, i) => (
        <sprite key={i} position={h.pos.clone().add(new THREE.Vector3(0, 0, 0.6).applyQuaternion(h.quat))} scale={night ? 9 : 5}>
          <spriteMaterial map={glow} color="#fff7ed" transparent opacity={night ? 0.9 : 0.45}
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
      {targets.map((t, k) => <primitive key={`t${k}`} object={t} />)}
      {targets.map((t, k) => (
        <spotLight key={k} ref={el => { spots.current[k] = el; }} target={t}
          color="#fff4e0" intensity={night ? 2200 : 700} distance={110} decay={2}
          angle={0.52} penumbra={0.7} />
      ))}
    </group>
  );
}

/* ═══ 7. World rendering ════════════════════════════════════════════════ */

const matCache = new Map<string, THREE.Material>();
function lookMat({ color, glow, metal, glass }: Look) {
  const key = `${color}|${glow}|${metal}|${glass}`;
  if (!matCache.has(key)) {
    matCache.set(key, glass
      ? new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, depthWrite: false })
      : new THREE.MeshStandardMaterial({
          color, roughness: metal ? 0.3 : 0.8, metalness: metal ? 0.7 : 0,
          emissive: glow ? color : "#000", emissiveIntensity: glow ? 2.2 : 0,
        }));
  }
  return matCache.get(key)!;
}

const mid = (b: Box): [number, number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
const dims = (b: Box): [number, number, number] => [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];

function BoxMesh({ b, material, cast = true }: { b: Box; material: THREE.Material; cast?: boolean }) {
  return (
    <mesh position={mid(b)} material={material} castShadow={cast} receiveShadow>
      <boxGeometry args={dims(b)} />
    </mesh>
  );
}

function SlidingDoor({ d, r, focus }: { d: Door; r: Rect; focus: THREE.Vector3 }) {
  const alongX = d.side === "n" || d.side === "s";
  const c = { s: r.z0, n: r.z1, w: r.x0, e: r.x1 }[d.side] + (d.side === "s" || d.side === "w" ? 1 : -1) * WALL_T / 2;
  const a = useRef<THREE.Mesh>(null);
  const b = useRef<THREE.Mesh>(null);
  const open = useRef(0);

  useFrame((_, dt) => {
    const dx = alongX ? focus.x - d.at : focus.x - c;
    const dz = alongX ? focus.z - c : focus.z - d.at;
    const near = Math.hypot(dx, dz) < d.width / 2 + 3 && focus.y < d.height;
    open.current = damp(open.current, near ? 1 : 0, 6, dt);
    const off = d.width / 4 + open.current * (d.width / 2 - 0.1);
    ([[a, -1], [b, 1]] as const).forEach(([ref, sign]) => {
      if (!ref.current) return;
      if (alongX) ref.current.position.x = d.at + sign * off;
      else ref.current.position.z = d.at + sign * off;
    });
  });

  const size: [number, number, number] = alongX ? [d.width / 2, d.height, 0.08] : [0.08, d.height, d.width / 2];
  const pos: [number, number, number] = alongX ? [d.at, d.height / 2, c] : [c, d.height / 2, d.at];
  return (
    <>
      {[a, b].map((ref, i) => (
        <mesh key={i} ref={ref} position={pos}>
          <boxGeometry args={size} />
          <meshStandardMaterial color="#e2e8f0" transparent opacity={0.3} roughness={0.05} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

function BuildingView({ b, focus, children }: { b: Building; focus: THREE.Vector3; children?: ReactNode }) {
  const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ color: b.wall, roughness: 0.55, metalness: 0.35 }), [b.wall]);
  const roof = useRef<THREE.Group>(null);
  const r = b.rect;
  const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const w = r.x1 - r.x0, d = r.z1 - r.z0;

  useFrame((_, dt) => {
    const inside = inRect(r, focus.x, focus.z, 0.5);
    wallMat.opacity = damp(wallMat.opacity, inside ? 0.15 : 1, 8, dt);
    const transparent = wallMat.opacity < 0.99;
    if (wallMat.transparent !== transparent) { wallMat.transparent = transparent; wallMat.needsUpdate = true; }
    wallMat.depthWrite = wallMat.opacity > 0.6;
    if (roof.current) roof.current.visible = !inside;
  });

  const glassMat = lookMat({ color: "#7fb4d6", glass: true });
  return (
    <group>
      <mesh position={[cx, 0.02, cz]} receiveShadow>
        <boxGeometry args={[w, 0.06, d]} />
        <meshStandardMaterial color={b.floor} roughness={0.35} metalness={0.3} />
      </mesh>
      {b.walls.map((wb, i) => <BoxMesh key={i} b={wb} material={wallMat} />)}
      {b.glass.map((gb, i) => <BoxMesh key={i} b={gb} material={glassMat} cast={false} />)}
      {b.pieces.filter(p => !p.hidden).map((p, i) => (
        <BoxMesh key={i} b={p} material={lookMat(p)} cast={!p.glow && !p.glass} />
      ))}
      {b.doors.filter(dr => dr.auto).map((dr, i) => <SlidingDoor key={i} d={dr} r={r} focus={focus} />)}

      <group ref={roof}>
        <mesh position={[cx, b.height + 0.25, cz]} castShadow>
          <boxGeometry args={[w + 1, 0.5, d + 1]} />
          <meshStandardMaterial color={b.roof} roughness={0.5} metalness={0.4} />
        </mesh>
      </group>
      {[-0.25, 0.25].map(f => (
        <mesh key={f} position={[cx + f * w, (b.upper ? b.upper - 0.35 : b.height - 0.4), cz]}>
          <boxGeometry args={[w * 0.3, 0.08, 0.5]} />
          <meshBasicMaterial color="#fff7ed" toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[cx, (b.upper ?? b.height) - 0.8, cz]} intensity={18} distance={Math.max(w, d) * 1.1} color="#ffedd5" />
      <Html position={[cx, b.height + 1.4, cz]} center distanceFactor={30} zIndexRange={[5, 0]}>
        <div className="pointer-events-none whitespace-nowrap border-l-2 border-amber-400 bg-zinc-950/85 px-3 py-1 text-[11px] font-black uppercase italic tracking-[0.18em] text-white">
          {b.name}
        </div>
      </Html>
      {children}
    </group>
  );
}

function Grandstand() {
  const seats = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), col = new THREE.Color();
    STAND_SEATS.forEach((s, i) => {
      m.makeTranslation(s.x, s.top - 0.05, s.z + 0.05);
      seats.current!.setMatrixAt(i, m);
      seats.current!.setColorAt(i, col.set(Math.floor((s.x + 20) / 3.6) % 2 ? "#c90020" : "#1c1c20"));
    });
    seats.current!.instanceMatrix.needsUpdate = true;
    if (seats.current!.instanceColor) seats.current!.instanceColor.needsUpdate = true;
  }, []);
  return (
    <group>
      {STAND_PIECES.map((p, i) => <BoxMesh key={i} b={p} material={lookMat(p)} />)}
      <instancedMesh ref={seats} args={[undefined, undefined, STAND_SEATS.length]} castShadow>
        <boxGeometry args={[0.6, 0.1, 0.5]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

/* ── Track ── */

function curve(coords: number[][], closed: boolean, n: number) {
  return new THREE.CatmullRomCurve3(coords.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, "centripetal").getPoints(n);
}

function ribbon(pts: THREE.Vector3[], width: number, y: number, offset = 0, uvLen = 6) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let dist = 0;
  pts.forEach((pt, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const n = new THREE.Vector3(-t.z, 0, t.x);
    const l = pt.clone().addScaledVector(n, offset + width / 2);
    const r = pt.clone().addScaledVector(n, offset - width / 2);
    pos.push(l.x, y, l.z, r.x, y, r.z);
    if (i > 0) dist += pt.distanceTo(pts[i - 1]);
    uv.push(dist / uvLen, 1, dist / uvLen, 0);
    if (i < pts.length - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function dataTexture(size: number, px: (x: number, y: number) => number) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = px(x, y), i = (y * size + x) * 4;
      data.set([v, v + 1, v + 3, 255], i);
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function Road({ pts, width, neon = false }: { pts: THREE.Vector3[]; width: number; neon?: boolean }) {
  const { surface, lines, glow, tex } = useMemo(() => {
    const hash = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return v - Math.floor(v); };
    const tex = dataTexture(128, (x, y) => clamp(46 + (hash(x, y) - 0.5) * 20 + (hash(x >> 3, y >> 3) - 0.5) * 12, 22, 74));
    return {
      tex,
      surface: ribbon(pts, width, 0.08),
      lines: [ribbon(pts, 0.25, 0.1, width / 2 - 0.5), ribbon(pts, 0.25, 0.1, -width / 2 + 0.5)],
      glow: neon ? [ribbon(pts, 0.3, 0.13, width / 2 + 1.9), ribbon(pts, 0.3, 0.13, -width / 2 - 1.9)] : [],
    };
  }, [pts, width, neon]);
  return (
    <group>
      <mesh geometry={surface} receiveShadow>
        <meshStandardMaterial map={tex} color="#8c9199" roughness={0.75} metalness={0.15} side={THREE.DoubleSide} />
      </mesh>
      {lines.map((g, i) => (
        <mesh key={i} geometry={g}><meshBasicMaterial color="#f3f3ef" side={THREE.DoubleSide} /></mesh>
      ))}
      {glow.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial color={i ? MAGENTA : NEON} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function StartLine() {
  const tex = useMemo(() => {
    const t = dataTexture(16, (x, y) => (((x >> 1) + (y >> 1)) % 2 ? 240 : 20));
    t.magFilter = THREE.NearestFilter;
    t.repeat.set(6, 1);
    return t;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[START.x, 0.11, START.z]}>
        <planeGeometry args={[TRACK_W, 1.6]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      {GANTRY_X.map(x => (
        <mesh key={x} position={[x, 3.5, START.z]} castShadow>
          <boxGeometry args={[0.4, 7, 0.4]} />
          <meshStandardMaterial color="#1c1c20" metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[START.x, 7, START.z]} castShadow>
        <boxGeometry args={[TRACK_W + 3.4, 0.7, 0.6]} />
        <meshStandardMaterial color="#111114" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[START.x, 6.62, START.z]}>
        <boxGeometry args={[TRACK_W + 3.4, 0.06, 0.64]} />
        <meshBasicMaterial color={NEON} toneMapped={false} />
      </mesh>
      {[-2, -1, 0, 1, 2].map(i => (
        <mesh key={i} position={[START.x + i * 1.1, 7, START.z - 0.32]}>
          <sphereGeometry args={[0.17, 12, 10]} />
          <meshBasicMaterial color={ALERT} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Kerbs() {
  const { geos, tex } = useMemo(() => {
    const tex = new THREE.DataTexture(new Uint8Array([255, 45, 61, 255, 236, 240, 245, 255]), 2, 1, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const geos = CORNERS.flatMap(c => {
      const pts: THREE.Vector3[] = [];
      for (let i = c.from - 3; i <= c.to + 3; i++) pts.push(TRACK_PTS[(i + TRACK_N) % TRACK_N]);
      return [1, -1].map(s => ribbon(pts, 1.2, 0.12, s * (TRACK_W / 2 + 0.5), 4));
    });
    return { geos, tex };
  }, []);
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial map={tex} roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

function TyreWalls() {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), col = new THREE.Color();
    let n = 0;
    TYRES.forEach(t => [0.17, 0.51].forEach((y, row) => {
      m.makeTranslation(t.x, y, t.z);
      ref.current!.setMatrixAt(n, m);
      ref.current!.setColorAt(n++, col.set(row && t.red ? NEON : "#1c222b"));
    }));
    ref.current!.instanceMatrix.needsUpdate = true;
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, TYRES.length * 2]} castShadow>
      <cylinderGeometry args={[0.5, 0.5, 0.34, 14]} />
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  );
}

function Trees() {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    TREES.forEach(([x, z], i) => {
      const s = 0.8 + hash2(x, z) * 0.7;
      trunk.current!.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, 2 * s, z));
      crown.current!.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, 5 * s, z));
    });
    trunk.current!.instanceMatrix.needsUpdate = true;
    crown.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, TREES.length]} castShadow>
        <cylinderGeometry args={[0.25, 0.45, 4, 7]} />
        <meshStandardMaterial color="#2a2320" />
      </instancedMesh>
      <instancedMesh ref={crown} args={[undefined, undefined, TREES.length]} castShadow>
        <coneGeometry args={[2.5, 6, 7]} />
        <meshStandardMaterial color="#173022" roughness={1} />
      </instancedMesh>
    </group>
  );
}

function Scenery() {
  const cx = (WORLD.x0 + WORLD.x1) / 2, cz = (WORLD.z0 + WORLD.z1) / 2;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.05, cz]} receiveShadow>
        <planeGeometry args={[WORLD.x1 - WORLD.x0 + 260, WORLD.z1 - WORLD.z0 + 260]} />
        <meshStandardMaterial color="#1d2a20" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-88, 0.03, -8]} receiveShadow>
        <planeGeometry args={[34, 72]} />
        <meshStandardMaterial color="#242a31" roughness={0.6} metalness={0.2} />
      </mesh>
      <Trees />
    </group>
  );
}

function FollowSun({ focus, night }: { focus: THREE.Vector3; night: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    l.position.set(focus.x + 70, 45, focus.z - 55);
    l.target.position.set(focus.x, 0, focus.z);
    l.target.updateMatrixWorld();
  });
  return (
    <directionalLight
      ref={light} intensity={night ? 0.35 : 1.7} color={night ? "#9fb6ff" : "#ffcf9e"} castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-40} shadow-camera-right={40}
      shadow-camera-top={40} shadow-camera-bottom={-40}
      shadow-camera-near={10} shadow-camera-far={260}
      shadow-bias={-0.0004}
    />
  );
}

function World({ focus, flag, night, game }: { focus: THREE.Vector3; flag: number; night: boolean; game: MutableRefObject<Game> }) {
  const flagColor = FLAGS[flag].color;
  return (
    <>
      {night
        ? <color attach="background" args={["#060608"]} />
        : <Sky distance={4500} sunPosition={[100, 5, -80]} turbidity={9} rayleigh={3} mieCoefficient={0.008} mieDirectionalG={0.9} />}
      <Stars radius={320} depth={80} count={night ? 6000 : 3000} factor={night ? 6 : 5} saturation={0} fade speed={0.4} />
      <fog key={night ? "n" : "d"} attach="fog" args={night ? ["#08080b", 90, 400] : ["#1b2232", 120, 460]} />
      <hemisphereLight args={night ? ["#4a5f8f", "#0a0d0a", 0.22] : ["#8fa3c9", "#161c16", 0.7]} />
      <ambientLight intensity={night ? 0.08 : 0.22} />
      <FollowSun focus={focus} night={night} />
      <Floodlights focus={focus} night={night} />
      <Npcs game={game} />

      <Scenery />
      <Road pts={TRACK_LOOP} width={TRACK_W} neon />
      <Road pts={PIT_PTS} width={8} />
      <Kerbs />
      <TyreWalls />
      <StartLine />

      <BuildingView b={GARAGE} focus={focus}>
        {GARAGE_CARS.map(c => <ShowCar key={c.z} {...c} />)}
      </BuildingView>
      <BuildingView b={TOWER} focus={focus}>
        <mesh position={[-86, TOWER.height + 2.5, 22]}>
          <sphereGeometry args={[0.45, 16, 12]} />
          <meshBasicMaterial color={flagColor} toneMapped={false} />
        </mesh>
        <mesh position={[-89, UP + 1.15, 22.8]}>
          <boxGeometry args={[1.6, 0.06, 0.5]} />
          <meshBasicMaterial color={flagColor} toneMapped={false} />
        </mesh>
      </BuildingView>
      <BuildingView b={FITNESS} focus={focus} />
      <Grandstand />
    </>
  );
}

/* ═══ 8. HUD ════════════════════════════════════════════════════════════ */

/** Chamfered panel corners: the one shape language used across the HUD. */
const cut = (n = 12): CSSProperties => ({
  clipPath: `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`,
});
/** Small caps label used everywhere, like the lobby's "CURRENT MODE" tags. */
const TAG = "text-[10px] font-black uppercase tracking-[0.2em] text-white/45";
const PANEL = "bg-zinc-950/85 ring-1 ring-inset ring-white/10 backdrop-blur-md";
const tyreColor = (v: number) => (v <= 0 ? ALERT : v < 30 ? "#ff5a3b" : v < 60 ? AMBER : OK);
const tyreStatus = (v: number) => (v <= 0 ? "Puncture" : v < 30 ? "Critical" : v < 60 ? "Worn" : "Good");
const hydroColor = (v: number) => (v < 25 ? ALERT : v < 50 ? AMBER : "#38bdf8");
const hydroStatus = (v: number) => (v >= 60 ? "Hydrated" : v >= 25 ? "Thirsty" : "Dehydrated");
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Keyframes and transitions shared by the HUD; motion is dropped for reduced-motion users. */
function HudStyles() {
  return (
    <style>{`
      @keyframes od-in { from { opacity: 0; transform: translateY(-6px) } to { opacity: 1; transform: none } }
      @keyframes od-up { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
      @keyframes od-blink { 50% { opacity: .3 } }
      @keyframes od-scan { from { transform: translateX(-100%) } to { transform: translateX(100%) } }
      .od-in { animation: od-in .28s cubic-bezier(.2,.8,.2,1) both }
      .od-up { animation: od-up .3s cubic-bezier(.2,.8,.2,1) both }
      .od-blink { animation: od-blink .7s steps(2, jump-none) infinite }
      .od-fill { transition: width .25s ease-out, background-color .3s, opacity .3s }
      .od-seg { transition: fill .15s linear }
      .od-scan::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(251,191,36,.35), transparent); animation: od-scan 1.2s linear infinite }
      @media (prefers-reduced-motion: reduce) {
        .od-in, .od-up, .od-blink, .od-scan::after { animation: none }
        .od-fill, .od-seg { transition: none }
      }
    `}</style>
  );
}

function Key({ k }: { k: string }) {
  return (
    <span className="inline-flex h-6 min-w-6 items-center justify-center bg-amber-400 px-1.5 text-[11px] font-black text-black" style={cut(4)}>
      {k}
    </span>
  );
}

function Label({ left, right, color }: { left: string; right?: string; color?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between text-[11px] font-bold">
      <span className={TAG}>{left}</span>
      {right && <span className="tabular-nums text-white" style={{ color }}>{right}</span>}
    </div>
  );
}

function Bar({ value, color, h = "h-1.5" }: { value: number; color: string; h?: string }) {
  return (
    <div className={`${h} overflow-hidden bg-white/10`}>
      <div className="od-fill h-full" style={{ width: `${clamp(value, 0, 100)}%`, background: color, boxShadow: `0 0 6px ${color}66` }} />
    </div>
  );
}

function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <Label left={label} right={`${Math.round(value)}%`} />
      <Bar value={value} color={color} />
    </div>
  );
}

function Chip({ text, color, blink }: { text: string; color: string; blink?: boolean }) {
  return (
    <span className={`px-1.5 py-0.5 text-[10px] font-black ${blink ? "od-blink" : ""}`} style={{ background: `${color}26`, color, boxShadow: `inset 0 0 0 1px ${color}80` }}>
      {text}
    </span>
  );
}

const fmt = (t: number | null) =>
  t === null ? "-:--.---" : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`;

const MAP = (() => {
  const W = 200, Hh = 140, pad = 10;
  const xs = TRACK_PTS.map(p => p.x), zs = TRACK_PTS.map(p => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const s = Math.min((W - pad * 2) / (maxX - minX), (Hh - pad * 2) / (maxZ - minZ));
  const ox = (W - (maxX - minX) * s) / 2, oy = (Hh - (maxZ - minZ) * s) / 2;
  const to = (x: number, z: number): [number, number] => [ox + (x - minX) * s, oy + (z - minZ) * s];
  const line = TRACK_PTS.map(p => to(p.x, p.z).map(v => v.toFixed(1)).join(",")).join(" ");
  return { W, H: Hh, to, line, start: to(START.x, START.z) };
})();

function MiniMap({ race }: { race: RaceInfo }) {
  const [cx, cy] = MAP.to(race.x, race.z);
  return (
    <svg viewBox={`0 0 ${MAP.W} ${MAP.H}`} className="w-full" aria-label="Track map">
      <polygon points={MAP.line} fill="none" stroke="rgba(251,191,36,.22)" strokeWidth={9} strokeLinejoin="round" />
      <polygon points={MAP.line} fill="none" stroke="#fff7ed" strokeWidth={2.2} strokeLinejoin="round" />
      <rect x={MAP.start[0] - 6} y={MAP.start[1] - 1.5} width={12} height={3} fill={ALERT} />
      <g style={{ transform: `translate(${cx}px, ${cy}px)`, transition: "transform 0.07s linear" }}>
        <circle r={8} fill={MAGENTA} opacity={0.3} />
        <circle r={4} fill={MAGENTA} stroke="#fff" strokeWidth={1.2} />
      </g>
    </svg>
  );
}

const SPEED_MAX = 240;
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
};
function arcPath(cx: number, cy: number, r: number, d0: number, d1: number) {
  const [x0, y0] = polar(cx, cy, r, d0), [x1, y1] = polar(cx, cy, r, d1);
  return `M${x0} ${y0} A${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Shift lights: green, amber, red, then the whole bar flashes blue at the change-up point. */
function ShiftLights({ rpm }: { rpm: number }) {
  const N = 12, lit = Math.round(clamp((rpm - 4800) / 3000, 0, 1) * N), shift = rpm >= 7900;
  return (
    <div className={`flex justify-center gap-1 ${shift ? "od-blink" : ""}`} aria-hidden>
      {Array.from({ length: N }, (_, i) => {
        const col = shift ? "#3b82f6" : i < 4 ? OK : i < 8 ? AMBER : ALERT;
        const on = shift || i < lit;
        return <span key={i} className="h-2 w-2 rounded-full" style={{ background: on ? col : "rgba(255,255,255,.1)", boxShadow: on ? `0 0 8px ${col}` : undefined }} />;
      })}
    </div>
  );
}

/** Segmented speedometer with rev arc, gear box and the nitro bank under it. */
function SpeedCluster({ hud }: { hud: HudState }) {
  const C = 110, SEG = 40, A0 = 140, SWEEP = 260;
  const lit = Math.round(Math.min(hud.speed / SPEED_MAX, 1) * SEG);
  const rpmF = Math.min(hud.rpm / 9000, 1);
  const shift = hud.rpm >= 7500;
  const nitroLit = Math.round(hud.nitro / 5);
  const digits = String(Math.min(hud.speed, 999)).padStart(3, "0");
  const lead = digits.length - String(hud.speed).length;
  const nitroState = hud.boost ? { t: "Boost", c: MAGENTA, b: true } : hud.nitro >= 100 ? { t: "Ready", c: OK, b: false } : hud.nitro < 15 ? { t: "Low", c: AMBER, b: false } : { t: "Charging", c: "#94a3b8", b: false };
  return (
    <div className="od-up flex w-60 flex-col gap-1.5 sm:w-72">
      <ShiftLights rpm={hud.gear === "N" || hud.gear === "R" ? 0 : hud.rpm} />
      <svg viewBox="0 0 220 190" className="w-full drop-shadow-[0_0_14px_rgba(251,191,36,.25)]" role="img" aria-label={`${hud.speed} km/h, gear ${hud.gear}`}>
        <circle cx={C} cy={C} r={106} fill="rgba(9,9,11,.86)" />
        <circle cx={C} cy={C} r={106} fill="none" stroke="rgba(251,191,36,.18)" strokeWidth={1} />
        {Array.from({ length: SEG }, (_, i) => {
          const d0 = A0 + (SWEEP * i) / SEG + 1, d1 = A0 + (SWEEP * (i + 1)) / SEG - 1;
          const [ax, ay] = polar(C, C, 98, d0), [bx, by] = polar(C, C, 98, d1);
          const [ex, ey] = polar(C, C, 86, d1), [fx, fy] = polar(C, C, 86, d0);
          const f = i / SEG;
          const col = f > 0.85 ? ALERT : f > 0.68 ? AMBER : NEON;
          return (
            <path key={i} className="od-seg" d={`M${ax} ${ay} A98 98 0 0 1 ${bx} ${by} L${ex} ${ey} A86 86 0 0 0 ${fx} ${fy}Z`}
              fill={i < lit ? col : "rgba(255,255,255,.07)"} />
          );
        })}
        {[0, 60, 120, 180, 240].map(v => {
          const [tx, ty] = polar(C, C, 72, A0 + (SWEEP * v) / SPEED_MAX);
          return <text key={v} x={tx} y={ty + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="rgba(255,255,255,.45)">{v}</text>;
        })}
        <path d={arcPath(C, C, 80, A0, A0 + SWEEP)} stroke="rgba(255,255,255,.08)" strokeWidth={3} fill="none" />
        {rpmF > 0.01 && (
          <path d={arcPath(C, C, 80, A0, A0 + SWEEP * rpmF)} stroke={shift ? ALERT : "#fff7ed"} strokeWidth={3} fill="none" strokeLinecap="round" />
        )}
        <text x={C} y={C + 10} textAnchor="middle" fontSize={58} fontWeight={800} fill="#fff" style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-2px" }}>
          <tspan fill="rgba(255,255,255,.16)">{digits.slice(0, lead)}</tspan>{digits.slice(lead)}
        </text>
        <text x={C} y={C + 27} textAnchor="middle" fontSize={11} fontWeight={600} fill="rgba(255,255,255,.75)">km/h</text>
        <rect x={C - 21} y={C + 36} width={42} height={32} fill={shift ? ALERT : "rgba(251,191,36,.12)"} stroke={shift ? ALERT : NEON} strokeWidth={1.2} />
        <text x={C} y={C + 61} textAnchor="middle" fontSize={26} fontWeight={800} fill="#fff">{hud.gear}</text>
        <text x={30} y={186} fontSize={10} fontWeight={700} fill="rgba(255,255,255,.6)" style={{ fontVariantNumeric: "tabular-nums" }}>{(hud.rpm / 1000).toFixed(1)}k rpm</text>
      </svg>
      <div className={`${PANEL} relative overflow-hidden px-3 py-2 ${hud.boost ? "od-scan" : ""}`} style={cut(8)}>
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
          <span className={`${TAG} flex items-center gap-1.5`}><Flame size={12} className="text-[#ff2d3d]" /> Nitro</span>
          <span className="flex items-center gap-2">
            <Chip text={nitroState.t} color={nitroState.c} blink={nitroState.b} />
            <span className="tabular-nums">{hud.nitro}%</span>
          </span>
        </div>
        <div className="flex gap-[3px]">
          {Array.from({ length: 20 }, (_, i) => (
            <div key={i} className="od-fill h-3 flex-1 -skew-x-12"
              style={{
                background: i < nitroLit ? MAGENTA : "rgba(255,255,255,.08)",
                boxShadow: i < nitroLit && hud.boost ? `0 0 8px ${MAGENTA}` : undefined,
              }} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Top-down car with each tyre coloured by integrity and its percentage beside it. */
function TyreDiagram({ tyres }: { tyres: number[] }) {
  const at = [[14, 18], [78, 18], [14, 82], [78, 82]];
  return (
    <svg viewBox="0 0 106 124" className="w-24 shrink-0" aria-hidden>
      <rect x={14} y={4} width={78} height={5} fill="rgba(251,191,36,.35)" />
      <rect x={22} y={114} width={62} height={6} fill="rgba(251,191,36,.35)" />
      <path d="M44 8 h18 l6 14 v20 l8 6 v32 l-8 8 v22 l-6 6 H44 l-6-6 V88 l-8-8 V48 l8-6 V22Z"
        fill="rgba(251,191,36,.08)" stroke="rgba(251,191,36,.6)" strokeWidth={1.2} />
      {tyres.map((t, i) => (
        <g key={i} className={t <= 0 ? "od-blink" : undefined}>
          <rect x={at[i][0]} y={at[i][1]} width={14} height={26} rx={2}
            fill={tyreColor(t)} opacity={t <= 0 ? 1 : 0.35 + (t / 100) * 0.65} className="od-seg" />
          <text x={at[i][0] + 7} y={at[i][1] + 16.5} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#05080d">{t <= 0 ? "!" : t}</text>
        </g>
      ))}
    </svg>
  );
}

function HydrationDrop({ value, id }: { value: number; id: string }) {
  const drop = "M20 2C20 2 5 20 5 30a15 15 0 0 0 30 0C35 20 20 2 20 2Z";
  const col = hydroColor(value);
  return (
    <svg viewBox="0 0 40 48" className={`h-12 w-10 shrink-0 ${value < 12 ? "od-blink" : ""}`} aria-hidden>
      <defs><clipPath id={id}><path d={drop} /></clipPath></defs>
      <path d={drop} fill="rgba(56,189,248,.08)" />
      <rect x={0} y={45 - (43 * value) / 100} width={40} height={48} fill={col} opacity={0.85} clipPath={`url(#${id})`}
        style={{ transition: "y .4s ease-out" }} />
      <path d={drop} fill="none" stroke={col} strokeWidth={1.5} />
    </svg>
  );
}

function HydrationBlock({ hud, id, hint }: { hud: HudState; id: string; hint: string }) {
  const col = hydroColor(hud.hydration);
  return (
    <div className="flex items-center gap-3">
      <HydrationDrop value={hud.hydration} id={id} />
      <div className="flex-1">
        <div className="flex items-baseline justify-between">
          <span className={TAG}>Driver hydration</span>
          <span className="text-lg font-black tabular-nums" style={{ color: col }}>{hud.hydration}%</span>
        </div>
        <Bar value={hud.hydration} color={col} />
        <p className="mt-1 text-[11px] font-bold" style={{ color: col }}>
          {hydroStatus(hud.hydration)}
          <span className="font-semibold text-white/50">
            {hud.hydroEta !== null && hud.hydration >= 25 ? ` · thirsty in ${mmss(hud.hydroEta)}` : ` · ${hint}`}
          </span>
        </p>
      </div>
    </div>
  );
}

function VitalsPanel({ hud }: { hud: HudState }) {
  const avg = Math.round(hud.tyres.reduce((a, b) => a + b, 0) / 4);
  const worst = Math.min(...hud.tyres);
  return (
    <div className={`od-up ${PANEL} w-80 border-l-2 border-amber-400 p-3`} style={cut()}>
      <div className="mb-2 flex items-center justify-between">
        <span className={TAG}>Tyre integrity</span>
        <span className="flex items-center gap-2">
          <Chip text={tyreStatus(worst)} color={tyreColor(worst)} blink={worst <= 0} />
          <span className="text-sm font-black tabular-nums" style={{ color: tyreColor(avg) }}>{avg}%</span>
        </span>
      </div>
      <div className="flex items-center gap-3">
        <TyreDiagram tyres={hud.tyres} />
        <div className="grid flex-1 gap-2">
          {hud.tyres.map((t, i) => (
            <div key={i}>
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-white/55">{TYRE_NAMES[i]}</span>
                <span className="tabular-nums" style={{ color: tyreColor(t) }}>{t <= 0 ? "Puncture" : `${t}%`}</span>
              </div>
              <div className="mt-0.5"><Bar value={t} color={tyreColor(t)} h="h-1" /></div>
            </div>
          ))}
        </div>
      </div>
      {hud.service && (
        <div className="od-scan relative mt-2 flex items-center gap-2 overflow-hidden bg-amber-400 px-2 py-1 text-[11px] font-black uppercase tracking-wider text-black">
          <Wrench size={12} strokeWidth={3} /> Pit crew working
        </div>
      )}
      <div className="mt-3 border-t border-white/10 pt-3">
        <HydrationBlock hud={hud} id="hydro-race" hint={hud.bottle > 0 ? "hold H to drink" : "box to refill"} />
        <div className="mt-2 flex items-center gap-2 text-[10px] text-white/50">
          <span>Drinks bottle</span>
          <div className="flex-1"><Bar value={hud.bottle} color="#38bdf8" h="h-1" /></div>
          <span className="tabular-nums">{hud.bottle}%</span>
        </div>
      </div>
    </div>
  );
}

function TimingTower({ race, flag }: { race: RaceInfo; flag: number }) {
  const f = FLAGS[flag];
  const valid = race.laps.filter(l => l.valid).sort((a, b) => a.time - b.time);
  const best = valid[0]?.time;
  const rows = [...valid, ...race.laps.filter(l => !l.valid)].slice(0, 5);
  return (
    <div className={`od-in ${PANEL} w-64 overflow-hidden text-xs`} style={cut()}>
      <div className="flex items-stretch font-bold">
        <div className="flex-1 border-l-2 border-amber-400 px-3 py-1.5 font-black uppercase italic tracking-[0.16em]">Time trial</div>
        <div className="px-3 py-1.5 tabular-nums">Lap {Math.max(race.lapNo, 1)}</div>
        <div className="px-2 py-1.5 text-[10px] font-black uppercase tracking-wider text-black" style={{ background: f.color }}>{f.label}</div>
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-white/10 px-3 py-2 text-white/60">
          {race.running ? "Timing your first lap" : "Cross the start line to start timing"}
        </p>
      ) : (
        rows.map((l, i) => (
          <div key={l.no} className={`od-in flex items-center gap-2 border-t border-white/10 px-2 py-1 ${l.time === best ? "bg-purple-500/20" : ""}`}>
            <span className="grid h-5 w-5 place-items-center bg-amber-400 text-[10px] font-black text-black">
              {l.valid ? i + 1 : "–"}
            </span>
            <span className="flex-1 font-semibold">Lap {l.no}</span>
            <span className="tabular-nums text-white/60">
              {!l.valid ? "Invalid" : l.time === best ? "Best" : `+${(l.time - (best ?? l.time)).toFixed(3)}`}
            </span>
            <span className="w-16 text-right font-bold tabular-nums">{fmt(l.time)}</span>
          </div>
        ))
      )}
    </div>
  );
}

function LapPanel({ race }: { race: RaceInfo }) {
  const d = race.delta;
  return (
    <div className={`od-in ${PANEL} w-60 overflow-hidden text-xs`} style={cut()}>
      <div className="flex font-bold">
        <div className="flex-1 border-l-2 border-amber-400 px-3 py-1.5 font-black uppercase italic tracking-[0.16em]">Lap {Math.max(race.lapNo, 1)}</div>
        <div className={`w-24 px-3 py-1.5 text-right tabular-nums transition-colors ${d === null ? "bg-white/10 text-white/50" : d <= 0 ? "bg-green-600" : "bg-red-600"}`}>
          {d === null ? "±0.000" : `${d <= 0 ? "−" : "+"}${Math.abs(d).toFixed(3)}`}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-y-0.5 px-3 py-2 tabular-nums">
        <span className="text-white/60">Current</span>
        <span className="text-right text-sm font-black">{race.running ? fmt(race.current) : "Out lap"}</span>
        <span className="text-white/60">Last</span>
        <span className="text-right">{fmt(race.last)}</span>
        <span className="text-white/60">Best</span>
        <span className="text-right text-purple-300">{fmt(race.best)}</span>
      </div>
      <div className="grid grid-cols-3 gap-0.5 p-0.5">
        {race.sectors.map((c, i) => (
          <div key={i} className="py-1 text-center text-[10px] font-black transition-colors" style={{ background: c.bg, color: c.fg }}>S{i + 1}</div>
        ))}
      </div>
      <div className="border-t border-white/10 p-2"><MiniMap race={race} /></div>
    </div>
  );
}

type Severity = "crit" | "warn" | "info";
const SEV: Record<Severity, { color: string; rank: number }> = {
  crit: { color: ALERT, rank: 0 }, warn: { color: AMBER, rank: 1 }, info: { color: NEON, rank: 2 },
};

function WarnIcon({ sev }: { sev: Severity }) {
  const Icon = sev === "info" ? Info : TriangleAlert;
  return <Icon size={15} strokeWidth={2.6} className="shrink-0" style={{ color: SEV[sev].color }} aria-hidden />;
}

function Warnings({ list }: { list: { text: string; sev: Severity }[] }) {
  const shown = [...list].sort((a, b) => SEV[a.sev].rank - SEV[b.sev].rank).slice(0, 3);
  return (
    <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-1.5" role="status" aria-live="polite">
      {shown.map(w => {
        const c = SEV[w.sev].color;
        return (
          <div key={w.text} className={`od-in ${PANEL} flex items-center gap-2 border-l-2 px-4 py-1.5 text-xs font-black uppercase tracking-wider`}
            style={{ ...cut(6), borderColor: c, color: c }}>
            <span className={w.sev === "crit" ? "od-blink" : undefined}><WarnIcon sev={w.sev} /></span>
            {w.text}
          </div>
        );
      })}
    </div>
  );
}

function raceWarnings(hud: HudState) {
  const list: { text: string; sev: Severity }[] = [];
  const flats = hud.tyres.map((t, i) => (t <= 0 ? TYRE_NAMES[i] : "")).filter(Boolean);
  if (hud.service) list.push({ text: "Pit crew servicing the car", sev: "info" });
  if (flats.length) list.push({ text: `Puncture ${flats.join(", ")}: return to the pit garage`, sev: "crit" });
  else if (Math.min(...hud.tyres) < 25) list.push({ text: "Tyres critical: box this lap", sev: "warn" });
  if (hud.hydration < 25)
    list.push({ text: hud.bottle > 0 ? "Dehydrated: hold H to drink" : "Dehydrated and bottle empty: box to refill", sev: "crit" });
  if (hud.race.off) list.push({ text: hud.race.running ? "Track limits: lap invalidated" : "Off track", sev: "warn" });
  if (hud.nitro < 10 && !hud.boost) list.push({ text: "Nitro bank empty", sev: "info" });
  return list;
}

function ScreenFx({ hud }: { hud: HudState }) {
  const dry = clamp((35 - hud.hydration) / 35, 0, 1);
  return (
    <>
      {dry > 0 && (
        <div className={`absolute inset-0 ${hud.hydration < 12 ? "animate-pulse" : ""}`}
          style={{ opacity: dry, background: "radial-gradient(ellipse at center, transparent 42%, rgba(70,0,12,.85) 100%)" }} />
      )}
      {hud.impact > 0.05 && (
        <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${80 + hud.impact * 140}px rgba(255,40,70,${hud.impact * 0.8})` }} />
      )}
      {hud.boost && <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 140px rgba(255,43,214,.3)" }} />}
    </>
  );
}

function RaceHud({ hud, flag }: { hud: HudState; flag: number }) {
  return (
    <>
      <div className="absolute left-3 top-3"><TimingTower race={hud.race} flag={flag} /></div>
      <div className="absolute right-3 top-3"><LapPanel race={hud.race} /></div>
      <Warnings list={raceWarnings(hud)} />
      <div className="absolute bottom-3 left-3"><VitalsPanel hud={hud} /></div>
      <div className="absolute bottom-3 right-3"><SpeedCluster hud={hud} /></div>
    </>
  );
}

function FootHud({ hud, flag, night }: { hud: HudState; flag: number; night: boolean }) {
  const f = FLAGS[flag];
  return (
    <>
      <div className={`od-in ${PANEL} absolute left-4 top-4 w-72 border-l-2 border-amber-400 px-4 py-3`} style={cut()}>
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-400">Overdrive · Training ground</p>
        <p key={hud.location} className="od-in mb-2 flex items-center gap-1.5 text-lg font-black uppercase italic tracking-wider"><MapPin size={15} className="text-[#ff2d3d]" />{hud.location}</p>
        <HydrationBlock hud={hud} id="hydro-foot" hint="drink at a water cooler" />
      </div>
      <div className={`od-in ${PANEL} absolute right-4 top-4 flex items-center gap-3 px-3 py-2 text-xs font-semibold`} style={cut(8)}>
        <span className="flex items-center gap-2">
          <Flag size={13} style={{ color: f.color }} />
          <span className="font-black uppercase tracking-wider">{f.label}</span>
        </span>
        <span className="text-white/30">|</span>
        <span className="flex items-center gap-1.5 font-black uppercase tracking-wider text-white/70">{night ? <Moon size={13} className="text-amber-400" /> : <Sun size={13} className="text-amber-400" />}{night ? "Night" : "Dusk"}</span>
      </div>
      {hud.hydration < 25 && <Warnings list={[{ text: "Dehydrated: drink at a water cooler", sev: "crit" }]} />}
    </>
  );
}

function Dialogue({ talk }: { talk: NonNullable<HudState["talk"]> }) {
  return (
    <div className="absolute bottom-40 left-1/2 w-[min(92vw,30rem)] -translate-x-1/2">
    <div key={talk.text} className={`od-up ${PANEL} border-l-2 border-amber-400 px-4 py-3`} style={cut(10)}>
      <p className="text-[11px] font-semibold">
        <MessageSquare size={12} className="mr-1.5 inline text-amber-400" />
        <span className="font-black uppercase tracking-[0.16em] text-amber-400">{talk.name}</span>
        <span className="uppercase tracking-wider text-white/40"> · {talk.role}</span>
      </p>
      <p className="mt-1 text-base font-semibold leading-snug text-white">{talk.text}</p>
      <p className="mt-1.5 text-[10px] text-white/40">Press <span className="font-bold text-white/70">E</span> again for more</p>
    </div>
    </div>
  );
}

function Hud({ hud, flag, night }: { hud: HudState; flag: number; night: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 text-white">
      <HudStyles />
      <ScreenFx hud={hud} />
      {hud.mode === "car" ? <RaceHud hud={hud} flag={flag} /> : <FootHud hud={hud} flag={flag} night={night} />}
      {hud.talk && hud.mode === "foot" && <Dialogue talk={hud.talk} />}
      {hud.prompts.length > 0 && (
        <div className="absolute bottom-28 left-1/2 flex -translate-x-1/2 flex-wrap justify-center gap-2">
          {hud.prompts.map(p => (
            <div key={p.key + p.text} className={`od-up ${PANEL} flex items-center gap-2 px-3 py-1.5 text-xs font-semibold`} style={cut(6)}>
              <Key k={p.key} /> {p.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TelemetryPanel({ hud, onClose }: { hud: HudState; onClose: () => void }) {
  const laps = hud.race.laps;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md border-l-2 border-amber-400 bg-zinc-950/95 p-5 text-white shadow-2xl" style={cut(16)}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-400">Pit garage strategy desk</p>
            <h2 className="mt-1 text-2xl font-black uppercase italic tracking-wider">Session sheet</h2>
          </div>
          <button onClick={onClose} className="bg-white/10 px-3 py-1.5 text-xs font-black uppercase tracking-wider transition-colors hover:bg-amber-400 hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
            Close
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
          {hud.tyres.map((t, i) => <Meter key={i} label={`Tyre ${TYRE_NAMES[i]}`} value={t} color={tyreColor(t)} />)}
          <Meter label="Driver hydration" value={hud.hydration} color={hydroColor(hud.hydration)} />
          <Meter label="Drinks bottle" value={hud.bottle} color="#38bdf8" />
          <Meter label="Nitro reserve" value={hud.nitro} color={MAGENTA} />
        </div>
        <p className="mt-3 text-[11px] text-white/50">Stop the car inside the garage and the crew changes tyres, refills nitro and swaps the bottle.</p>
        {laps.length === 0 ? (
          <p className="mt-4 text-xs text-white/50">No timed laps yet. Drive out and cross the start line to start timing.</p>
        ) : (
          <table className="mt-4 w-full text-xs">
            <tbody>
              {laps.map(l => (
                <tr key={l.no} className="border-t border-white/10">
                  <td className="py-1.5 text-white/60">Lap {l.no}</td>
                  <td className="py-1.5 font-bold tabular-nums">{fmt(l.time)}</td>
                  <td className="py-1.5 text-right text-white/60">
                    {!l.valid ? "Invalid" : l.time === hud.race.best ? "Best" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ═══ 9. Root ═══════════════════════════════════════════════════════════ */

export default function TrainingGround() {
  const game = useRef<Game>(createGame());
  const rigRef = useRef<Rig | null>(null);
  const playerRef = useRef<THREE.Group>(null);
  const carRef = useRef<THREE.Group>(null);
  const activeRef = useRef(true);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const [hud, setHud] = useState<HudState>(() => readHud(game.current));
  const [panel, setPanel] = useState(false);
  const [flag, setFlag] = useState(0);
  const [night, setNight] = useState(false);
  activeRef.current = !panel;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      held.add(e.code);
      if (e.repeat) return;
      const g = game.current;
      if (panel) {
        if (e.code === "Escape" || e.code === "KeyE") setPanel(false);
        return;
      }
      if (e.code === "KeyE")
        interact(g, id => {
          if (id === "telemetry") setPanel(true);
          else if (id === "flag") setFlag(f => (f + 1) % FLAGS.length);
          else g.driver.hydration = 100;
        });
      if (e.code === "KeyN") setNight(n => !n);
      if (e.code === "KeyF" && g.mode === "foot") toggleSit(g, rigRef.current);
      if (e.code === "KeyC" && g.mode === "foot" && g.player.state === "free") {
        g.player.state = "emote";
        rigRef.current?.play("clap", 0.15);
      }
      if (e.code === "KeyR" && g.mode === "car") {
        Object.assign(g.car, { yaw: 0, speed: 0, slip: 0 });
        g.car.pos.copy(CAR_SPAWN);
        g.lap.running = false;
      }
    };
    const up = (e: KeyboardEvent) => held.delete(e.code);
    const clear = () => held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [panel]);

  const focus = game.current.focus;
  const dry = clamp((35 - hud.hydration) / 35, 0, 1);

  return (
    <div
      className="relative h-full min-h-[640px] w-full select-none overflow-hidden bg-[#060608] font-['Rajdhani',_'Orbitron',_system-ui,_sans-serif]"
      onPointerDown={e => { if (!(e.target as HTMLElement).closest("button")) drag.current = { x: e.clientX, y: e.clientY }; }}
      onPointerMove={e => {
        if (!drag.current) return;
        const cam = game.current.cam;
        cam.yaw -= (e.clientX - drag.current.x) * 0.005;
        cam.pitch = clamp(cam.pitch + (e.clientY - drag.current.y) * 0.01, -1, 1);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerLeave={() => { drag.current = null; }}
      onWheel={e => { const cam = game.current.cam; cam.zoom = clamp(cam.zoom + e.deltaY * 0.001, 0.6, 1.8); }}
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [-62, 4, -6], fov: 62, near: 0.1, far: 900 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        style={dry > 0 ? { filter: `saturate(${1 - dry * 0.6}) blur(${hud.hydration < 12 ? 1.2 : 0}px)` } : undefined}
      >
        <World focus={focus} flag={flag} night={night} game={game} />

        <group ref={playerRef}>
          <AssetBoundary fallback={<ProceduralDriver rigRef={rigRef} />}>
            <Suspense fallback={<ProceduralDriver rigRef={rigRef} />}>
              <GltfDriver rigRef={rigRef} />
            </Suspense>
          </AssetBoundary>
        </group>

        <group ref={carRef}>
          <Underglow />
          <AssetBoundary fallback={<ProceduralCoupe />}>
            <Suspense fallback={<ProceduralCoupe />}>
              <GltfCar />
            </Suspense>
          </AssetBoundary>
        </group>

        <GameLoop game={game} rigRef={rigRef} playerRef={playerRef} carRef={carRef} activeRef={activeRef} onHud={setHud} />
      </Canvas>

      <Hud hud={hud} flag={flag} night={night} />
      {panel && <TelemetryPanel hud={hud} onClose={() => setPanel(false)} />}
    </div>
  );
}