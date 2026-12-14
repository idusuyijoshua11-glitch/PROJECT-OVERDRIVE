/**
 * lanTrack.ts
 * The LAN circuit: one closed loop that every client builds the same way,
 * so positions, laps and the minimap line up for everyone.
 */
import * as THREE from "three";

export type TrackEnvironment = "f1-track" | "normal-road";

export type TrackSample = {
  x: number;
  z: number;
  /** unit tangent (direction of travel) */
  tx: number;
  tz: number;
  /** unit normal pointing to the left of travel */
  nx: number;
  nz: number;
};

export type PitLane = {
  /** progress values along the track (0..1) */
  entryU: number;
  entryEndU: number;
  exitStartU: number;
  exitU: number;
  boxU: number;
  /** lateral offsets (negative = right of travel) */
  inner: number;
  outer: number;
  /** pit-lane speed limit, m/s (80 km/h) */
  limit: number;
};

export type Track = {
  name: string;
  samples: TrackSample[];
  length: number;
  halfWidth: number;
  /** distance from the edge of the road to the wall */
  runoff: number;
  /** progress (0..1) of the start/finish line */
  startU: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  pit: PitLane;
};

/** Control points (metres). Start straight first, driving towards -z. */
const CONTROL_POINTS: [number, number][] = [
  [0, 70], [0, -30], [6, -75], [35, -105], [80, -110], [118, -85],
  [125, -45], [100, -12], [72, 15], [80, 50], [118, 62], [160, 72],
  [182, 108], [165, 148], [120, 165], [70, 160], [35, 140], [12, 110],
];

const SAMPLE_COUNT = 1000;

const cache = new Map<TrackEnvironment, Track>();

export function getTrack(environment: TrackEnvironment = "f1-track"): Track {
  const hit = cache.get(environment);
  if (hit) return hit;

  const curve = new THREE.CatmullRomCurve3(
    CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal"
  );

  const points = curve.getSpacedPoints(SAMPLE_COUNT).slice(0, SAMPLE_COUNT);
  const samples: TrackSample[] = points.map((p, i) => {
    const next = points[(i + 1) % SAMPLE_COUNT];
    const prev = points[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // left of travel: rotate tangent +90° around Y (x,z) -> (z, -x)
    return { x: p.x, z: p.z, tx, tz, nx: tz, nz: -tx };
  });

  const xs = samples.map((s) => s.x);
  const zs = samples.map((s) => s.z);

  const halfWidth = environment === "f1-track" ? 7.5 : 6;
  const runoff = environment === "f1-track" ? 6 : 2.5;
  const wall = halfWidth + runoff;

  const track: Track = {
    name: environment === "f1-track" ? "LAGOS LAN CIRCUIT" : "LAGOS STREET CIRCUIT",
    samples,
    length: curve.getLength(),
    halfWidth,
    runoff,
    startU: 0.09,
    // Pit lane runs alongside the main straight, on the right (infield) side.
    pit: {
      entryU: 0.004,
      entryEndU: 0.03,
      exitStartU: 0.085,
      exitU: 0.115,
      boxU: 0.058,
      inner: -(wall + 0.3),
      outer: -(wall + 11),
      limit: 80 / 3.6,
    },
    bounds: {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    },
  };

  cache.set(environment, track);
  return track;
}

/** Is u inside [a, b] going forward round the loop? */
export function uBetween(u: number, a: number, b: number) {
  const span = (((b - a) % 1) + 1) % 1;
  const d = (((u - a) % 1) + 1) % 1;
  return d <= span;
}

const uFrac = (u: number, a: number, b: number) =>
  ((((u - a) % 1) + 1) % 1) / ((((b - a) % 1) + 1) % 1 || 1);

export const inPitZone = (track: Track, u: number) => uBetween(u, track.pit.entryU, track.pit.exitU);

export const inPitGap = (track: Track, u: number) =>
  uBetween(u, track.pit.entryU, track.pit.entryEndU) || uBetween(u, track.pit.exitStartU, track.pit.exitU);

/** Outer edge of the pit lane at u: widens at the entry, narrows back at the exit. */
export function pitOuterAt(track: Track, u: number) {
  const p = track.pit;
  const wall = -(track.halfWidth + track.runoff);
  if (uBetween(u, p.entryU, p.entryEndU)) return wall + (p.outer - wall) * uFrac(u, p.entryU, p.entryEndU);
  if (uBetween(u, p.exitStartU, p.exitU)) return p.outer + (wall - p.outer) * uFrac(u, p.exitStartU, p.exitU);
  return p.outer;
}

/** Track split into 3 marshal sectors, counted from the start line. */
export const sectorOf = (track: Track, u: number) => Math.min(2, Math.floor(fromStart(track, u) * 3));

export const sampleAt = (track: Track, u: number) =>
  track.samples[((Math.round(u * SAMPLE_COUNT) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];

/** Car yaw that faces along the track (car moves x += sin(yaw), z -= cos(yaw)). */
export const yawFor = (s: TrackSample) => Math.atan2(s.tx, -s.tz);

/**
 * Find the nearest centre-line sample. Pass the previous index to search
 * only nearby (fast, and can't jump across the infield).
 */
export function locate(track: Track, x: number, z: number, hint = -1) {
  const n = track.samples.length;
  let best = 0;
  let bestD = Infinity;

  const check = (i: number) => {
    const s = track.samples[(i + n) % n];
    const d = (s.x - x) ** 2 + (s.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = (i + n) % n;
    }
  };

  if (hint < 0) for (let i = 0; i < n; i++) check(i);
  else for (let i = hint - 45; i <= hint + 45; i++) check(i);

  const s = track.samples[best];
  // signed lateral offset (+ = left of travel)
  const lateral = (x - s.x) * s.nx + (z - s.z) * s.nz;
  return { index: best, u: best / n, lateral, sample: s };
}

/** Progress measured from the start line, 0..1. */
export const fromStart = (track: Track, u: number) => (((u - track.startU) % 1) + 1) % 1;

/** Grid slot for a player: two columns, staggered, behind the start line. */
export function gridSlot(track: Track, index: number) {
  const row = Math.floor(index / 2);
  const back = 9 + row * 7 + (index % 2) * 3.5;
  const u = track.startU - back / track.length;
  const s = sampleAt(track, u);
  const side = index % 2 === 0 ? 1 : -1;
  const offset = side * Math.min(track.halfWidth * 0.45, 3.2);
  return {
    x: s.x + s.nx * offset,
    z: s.z + s.nz * offset,
    yaw: yawFor(s),
  };
}

/** Flat ribbon along the track between two lateral offsets. */
type Offset = number | ((i: number) => number);
const offsetAt = (o: Offset, i: number) => (typeof o === "number" ? o : o(i));

export function ribbonGeometry(
  track: Track,
  inner: Offset,
  outer: Offset,
  y: number,
  colorAt?: (i: number) => [number, number, number],
  include?: (i: number) => boolean
) {
  const n = track.samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const colors = colorAt ? new Float32Array((n + 1) * 2 * 3) : null;
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices: number[] = [];

  for (let k = 0; k <= n; k++) {
    const s = track.samples[k % n];
    const a = k * 2;
    const ii = offsetAt(inner, k % n);
    const oo = offsetAt(outer, k % n);
    positions.set([s.x + s.nx * ii, y, s.z + s.nz * ii], a * 3);
    positions.set([s.x + s.nx * oo, y, s.z + s.nz * oo], (a + 1) * 3);
    uvs.set([0, (k / n) * track.length * 0.1, 1, (k / n) * track.length * 0.1], a * 2);
    if (colors && colorAt) {
      const c = colorAt(k % n);
      colors.set(c, a * 3);
      colors.set(c, (a + 1) * 3);
    }
    if (k < n && (!include || include(k))) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Vertical wall following the track at a lateral offset. */
export function wallGeometry(
  track: Track,
  offset: Offset,
  height: number,
  colorAt: (i: number) => [number, number, number],
  include?: (i: number) => boolean
) {
  const n = track.samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const colors = new Float32Array((n + 1) * 2 * 3);
  const indices: number[] = [];

  for (let k = 0; k <= n; k++) {
    const s = track.samples[k % n];
    const off = offsetAt(offset, k % n);
    const x = s.x + s.nx * off;
    const z = s.z + s.nz * off;
    const a = k * 2;
    positions.set([x, 0, z], a * 3);
    positions.set([x, height, z], (a + 1) * 3);
    const c = colorAt(k % n);
    colors.set(c, a * 3);
    colors.set(c, (a + 1) * 3);
    if (k < n && (!include || include(k))) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** SVG path of the centre line for the minimap. */
export function minimapPath(track: Track, step = 8) {
  const parts: string[] = [];
  for (let i = 0; i < track.samples.length; i += step) {
    const s = track.samples[i];
    parts.push(`${i ? "L" : "M"}${s.x.toFixed(1)} ${s.z.toFixed(1)}`);
  }
  return parts.join(" ") + "Z";
}
