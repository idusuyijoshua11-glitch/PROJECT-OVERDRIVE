// Track shapes and car physics limits. Pure math, no browser code,
// so the server can use it to work out the fastest possible lap.

export type TrackId = 'alley' | 'docks' | 'downtown' | 'neon' | 'skyline';

export interface Vec {
  x: number;
  y: number;
}

export interface Track {
  id: TrackId;
  name: string;
  width: number; // road width in px
  points: Vec[]; // closed centre line, points[0] is the start/finish line
  cumulative: number[]; // distance along the line to each point
  length: number; // length of the centre line
  colors: { ground: string; road: string; edge: string; glow: string };
}

/** Car limits. The server's anti-cheat uses MAX_SPEED, so keep them in one place. */
export const CAR_PHYSICS = {
  MAX_SPEED: 620, // px/s on the road
  REVERSE_SPEED: 180,
  ACCEL: 430,
  BRAKE: 1000,
  ROLL_DRAG: 0.45, // per second when coasting
  OFFROAD_MAX: 0.38, // share of max speed off the road
  STEER: 2.7, // rad/s at good speed
} as const;

interface Shape {
  radius: number;
  sx: number;
  sy: number;
  waves: Array<[harmonic: number, amplitude: number, phase: number]>;
}

const SHAPES: Record<TrackId, { name: string; width: number; shape: Shape; colors: Track['colors'] }> = {
  alley: {
    name: 'Back Alley', width: 150,
    shape: { radius: 1000, sx: 1.25, sy: 0.85, waves: [[2, 0.1, 0.4], [3, 0.08, 1.1]] },
    colors: { ground: '#1b1712', road: '#3a3530', edge: '#ffb020', glow: 'rgba(255,176,32,0.35)' },
  },
  docks: {
    name: 'Harbor Docks', width: 145,
    shape: { radius: 1100, sx: 1.35, sy: 0.8, waves: [[2, 0.12, 2.0], [4, 0.06, 0.3]] },
    colors: { ground: '#0d1a22', road: '#2c3640', edge: '#2ec4ff', glow: 'rgba(46,196,255,0.35)' },
  },
  downtown: {
    name: 'Downtown', width: 140,
    shape: { radius: 1150, sx: 1.2, sy: 0.95, waves: [[3, 0.12, 0.2], [5, 0.04, 1.7]] },
    colors: { ground: '#1a0f14', road: '#33292d', edge: '#ff4d6d', glow: 'rgba(255,77,109,0.35)' },
  },
  neon: {
    name: 'Neon Highway', width: 140,
    shape: { radius: 1250, sx: 1.45, sy: 0.75, waves: [[2, 0.14, 1.3], [3, 0.07, 2.4]] },
    colors: { ground: '#120b1f', road: '#2a2338', edge: '#b04dff', glow: 'rgba(176,77,255,0.4)' },
  },
  skyline: {
    name: 'Skyline Circuit', width: 135,
    shape: { radius: 1300, sx: 1.3, sy: 0.9, waves: [[3, 0.13, 0.9], [4, 0.06, 2.2], [5, 0.03, 0.5]] },
    colors: { ground: '#08170f', road: '#24302a', edge: '#39ff88', glow: 'rgba(57,255,136,0.35)' },
  },
};

const SAMPLES = 480;
const cache = new Map<TrackId, Track>();

export function getTrack(id: TrackId): Track {
  const hit = cache.get(id);
  if (hit) return hit;
  const def = SHAPES[id];
  const { radius, sx, sy, waves } = def.shape;
  const points: Vec[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    // Start at the bottom of the loop and run clockwise on screen.
    const t = Math.PI / 2 - (i / SAMPLES) * Math.PI * 2;
    let r = 1;
    for (const [h, a, p] of waves) r += a * Math.cos(h * t + p);
    points.push({ x: Math.cos(t) * radius * r * sx, y: Math.sin(t) * radius * r * sy });
  }
  const cumulative: number[] = [0];
  for (let i = 1; i <= SAMPLES; i++) {
    const a = points[i - 1];
    const b = points[i % SAMPLES];
    cumulative.push(cumulative[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const track: Track = {
    id, name: def.name, width: def.width, points,
    cumulative, length: cumulative[SAMPLES], colors: def.colors,
  };
  cache.set(id, track);
  return track;
}

/** Direction of the road at point i (unit vector). */
export function tangentAt(track: Track, i: number): Vec {
  const n = track.points.length;
  const a = track.points[(i - 1 + n) % n];
  const b = track.points[(i + 1) % n];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
}

/**
 * Finds where a position sits along the track.
 * Searches near `hint` (last known index) so it can't jump across the infield.
 */
export function locateOnTrack(
  track: Track, pos: Vec, hint: number, window = 40,
): { index: number; fraction: number; offset: number } {
  const n = track.points.length;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const p = track.points[i];
    const d = (p.x - pos.x) ** 2 + (p.y - pos.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // Project onto the segment best -> best+1 for a smooth fraction.
  const a = track.points[best];
  const b = track.points[(best + 1) % n];
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const segLen2 = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((pos.x - a.x) * abx + (pos.y - a.y) * aby) / segLen2));
  const dist = track.cumulative[best] + t * Math.sqrt(segLen2);
  return { index: best, fraction: dist / track.length, offset: Math.sqrt(bestD) };
}

/** Fastest lap physically possible (hugging the inside line at top speed). */
export function minLapMs(id: TrackId): number {
  const t = getTrack(id);
  const insideLine = t.length - Math.PI * t.width;
  return (insideLine / CAR_PHYSICS.MAX_SPEED) * 1000;
}
