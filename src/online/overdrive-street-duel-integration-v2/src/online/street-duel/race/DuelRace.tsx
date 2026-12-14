// The 2-lap race itself: a top-down canvas racer with keyboard and touch controls.
// It reports the car to the server ~20x a second and draws the opponent from
// the server's updates. Swap it for your own driving engine by passing a
// component with the same props to <StreetDuel RaceComponent={...} />.

import {
  useEffect, useRef, useState,
  type MouseEvent as ReactMouseEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CAR_PHYSICS, getTrack, locateOnTrack, tangentAt, type Track, type TrackId, type Vec,
} from '../shared/tracks';
import type { CarState } from '../shared/protocol';
import type { OpponentSnapshot } from '../useStreetDuel';

export interface RaceHudInfo {
  total: number; // laps done (e.g. 1.42)
  speed: number; // px/s
  opponentTotal: number;
  offRoad: boolean;
}

export interface DuelRaceProps {
  trackId: TrackId;
  slot: 0 | 1;
  goAt: number; // Date.now() time of GO
  laps: number;
  accent: string;
  opponentName: string;
  opponentRef: MutableRefObject<OpponentSnapshot | null>;
  startState?: CarState; // continue from here after a reconnect
  onState: (s: CarState) => void;
  onHud?: (h: RaceHudInfo) => void;
  /** Optional: drive the car from code (tests, demo bots). Return the keys to press. */
  controller?: (car: { x: number; y: number; angle: number; speed: number }, track: Track, trackIndex: number) => Partial<Input>;
}

export interface Input { up: boolean; down: boolean; left: boolean; right: boolean }

const OPPONENT_COLOR = '#f2f2f2';
const LANE_OFFSET = 34;
const GRID_BACK = 70;

/** Grid position for a lane, just behind the start line. */
export function gridSpot(track: Track, slot: 0 | 1): { x: number; y: number; angle: number } {
  const n = track.points.length;
  let idx = n - 1;
  let back = 0;
  while (back < GRID_BACK && idx > 0) {
    const a = track.points[idx];
    const b = track.points[(idx + 1) % n];
    back += Math.hypot(b.x - a.x, b.y - a.y);
    idx--;
  }
  const p = track.points[idx];
  const t = tangentAt(track, idx);
  const side = slot === 0 ? -1 : 1;
  return { x: p.x - t.y * side * LANE_OFFSET, y: p.y + t.x * side * LANE_OFFSET, angle: Math.atan2(t.y, t.x) };
}

function trackPath(track: Track): Path2D {
  const path = new Path2D();
  track.points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  return path;
}

function hash(i: number, j: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string, braking: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // underglow
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.ellipse(0, 0, 40, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.roundRect(-25, -12, 54, 28, 7);
  ctx.fill();
  // body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-27, -13, 54, 26, 7);
  ctx.fill();
  // cabin + windscreen
  ctx.fillStyle = 'rgba(10,12,20,0.85)';
  ctx.beginPath();
  ctx.roundRect(-10, -10, 22, 20, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,200,255,0.35)';
  ctx.fillRect(7, -9, 5, 18);
  // racing stripe
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(-27, -2.5, 17, 5);
  ctx.fillRect(12, -2.5, 15, 5);
  // lights
  ctx.fillStyle = '#fff6c2';
  ctx.fillRect(24, -11, 3, 6);
  ctx.fillRect(24, 5, 3, 6);
  ctx.fillStyle = braking ? '#ff2a2a' : '#8a1010';
  ctx.fillRect(-27, -11, 3, 6);
  ctx.fillRect(-27, 5, 3, 6);
  ctx.restore();
}

export function DuelRace(props: DuelRaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<Input>({ up: false, down: false, left: false, right: false });
  const propsRef = useRef(props);
  propsRef.current = props;
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);

  // Keyboard
  useEffect(() => {
    const map: Record<string, keyof Input> = {
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    };
    const set = (e: KeyboardEvent, v: boolean) => {
      const k = map[e.code];
      if (!k) return;
      e.preventDefault();
      inputRef.current[k] = v;
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    const blur = () => (inputRef.current = { up: false, down: false, left: false, right: false });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const { trackId, slot, startState } = propsRef.current;
    const track = getTrack(trackId);
    const path = trackPath(track);
    const P = CAR_PHYSICS;

    const spawn = startState ?? { ...gridSpot(track, slot), speed: 0, total: 0 };
    const car = { x: spawn.x, y: spawn.y, angle: spawn.angle, speed: 0 };
    let loc = locateOnTrack(track, car, startState ? 0 : track.points.length - 1, startState ? track.points.length : 12);
    let hint = loc.index;
    let frac = loc.fraction;
    let total = startState ? startState.total : frac > 0.5 ? frac - 1 : frac;

    const oppGrid = gridSpot(track, slot === 0 ? 1 : 0);
    const opp = { x: oppGrid.x, y: oppGrid.y, angle: oppGrid.angle, total: 0 };

    let last = performance.now();
    let lastHud = 0;
    let raf = 0;
    let braking = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Minimap bounds
    const xs = track.points.map((p) => p.x);
    const ys = track.points.map((p) => p.y);
    const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const started = Date.now() >= p.goAt;
      const input = p.controller ? { ...inputRef.current, ...p.controller(car, track, hint) } : inputRef.current;

      // ---- physics
      const onRoad = loc.offset <= track.width / 2;
      braking = false;
      if (started) {
        const max = onRoad ? P.MAX_SPEED : P.MAX_SPEED * P.OFFROAD_MAX;
        if (input.up) car.speed += P.ACCEL * dt;
        if (input.down) {
          braking = car.speed > 0;
          car.speed -= (car.speed > 0 ? P.BRAKE : P.ACCEL * 0.6) * dt;
        }
        if (!input.up && !input.down) car.speed *= 1 - P.ROLL_DRAG * dt;
        if (car.speed > max) car.speed = Math.max(max, car.speed - 1400 * dt);
        if (car.speed < -P.REVERSE_SPEED) car.speed = -P.REVERSE_SPEED;
        const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const grip = Math.max(-1, Math.min(1, car.speed / 260));
        car.angle += steer * P.STEER * grip * dt;
        car.x += Math.cos(car.angle) * car.speed * dt;
        car.y += Math.sin(car.angle) * car.speed * dt;
      }

      // ---- progress (same maths as the server)
      loc = locateOnTrack(track, car, hint);
      let d = loc.fraction - frac;
      if (d > 0.5) d -= 1;
      if (d < -0.5) d += 1;
      total += d;
      frac = loc.fraction;
      hint = loc.index;

      p.onState({ x: car.x, y: car.y, angle: car.angle, speed: car.speed, total });

      // ---- opponent (smooth towards the latest server update)
      const snap = p.opponentRef.current;
      if (snap) {
        const age = Math.min(0.15, (now - snap.receivedAt) / 1000);
        const s = snap.state;
        const tx = s.x + Math.cos(s.angle) * s.speed * age;
        const ty = s.y + Math.sin(s.angle) * s.speed * age;
        const k = Math.min(1, dt * 12);
        opp.x += (tx - opp.x) * k;
        opp.y += (ty - opp.y) * k;
        let da = s.angle - opp.angle;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        opp.angle += da * k;
        opp.total = s.total;
      }

      if (p.onHud && now - lastHud > 100) {
        lastHud = now;
        p.onHud({ total, speed: car.speed, opponentTotal: opp.total, offRoad: !onRoad });
      }

      // ---- draw
      const W = canvas.width;
      const H = canvas.height;
      const dpr = W / Math.max(1, canvas.clientWidth);
      const base = Math.min(W, H) / dpr < 600 ? 0.48 : 0.62;
      const zoom = base * dpr * (1 - 0.18 * Math.min(1, Math.abs(car.speed) / P.MAX_SPEED));
      const camX = car.x + Math.cos(car.angle) * car.speed * 0.3;
      const camY = car.y + Math.sin(car.angle) * car.speed * 0.3;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = track.colors.ground;
      ctx.fillRect(0, 0, W, H);
      ctx.setTransform(zoom, 0, 0, zoom, W / 2 - camX * zoom, H / 2 - camY * zoom);

      // city blocks
      const view = { x0: camX - W / 2 / zoom, x1: camX + W / 2 / zoom, y0: camY - H / 2 / zoom, y1: camY + H / 2 / zoom };
      const cell = 260;
      for (let i = Math.floor(view.x0 / cell); i <= Math.floor(view.x1 / cell); i++) {
        for (let j = Math.floor(view.y0 / cell); j <= Math.floor(view.y1 / cell); j++) {
          const h = hash(i, j);
          if (h < 0.35) continue;
          ctx.fillStyle = h > 0.8 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.04)';
          ctx.fillRect(i * cell + 28, j * cell + 28, cell - 56, cell - 56);
          if (h > 0.6) {
            ctx.fillStyle = track.colors.glow;
            for (let w = 0; w < 4; w++) {
              if (hash(i * 7 + w, j * 3) > 0.5) ctx.fillRect(i * cell + 48 + w * 44, j * cell + 50, 18, 10);
            }
          }
        }
      }

      // road
      ctx.lineJoin = 'round';
      ctx.strokeStyle = track.colors.glow;
      ctx.lineWidth = track.width + 46;
      ctx.stroke(path);
      ctx.strokeStyle = track.colors.edge;
      ctx.lineWidth = track.width + 12;
      ctx.stroke(path);
      ctx.strokeStyle = track.colors.road;
      ctx.lineWidth = track.width;
      ctx.stroke(path);
      ctx.setLineDash([44, 46]);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 4;
      ctx.stroke(path);
      ctx.setLineDash([]);

      // start / finish line
      {
        const s0 = track.points[0];
        const t0 = tangentAt(track, 0);
        ctx.save();
        ctx.translate(s0.x, s0.y);
        ctx.rotate(Math.atan2(t0.y, t0.x));
        const sq = track.width / 10;
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 10; c++) {
            ctx.fillStyle = (r + c) % 2 ? '#111' : '#f5f5f5';
            ctx.fillRect(-sq + r * sq, -track.width / 2 + c * sq, sq, sq);
          }
        }
        ctx.restore();
      }

      drawCar(ctx, opp.x, opp.y, opp.angle, OPPONENT_COLOR, false);
      drawCar(ctx, car.x, car.y, car.angle, p.accent, braking);

      // ---- screen-space extras
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // opponent name tag
      const sx = (opp.x - camX) * zoom + W / 2;
      const sy = (opp.y - camY) * zoom + H / 2;
      if (sx > -50 && sx < W + 50 && sy > -50 && sy < H + 50) {
        ctx.font = `700 ${12 * dpr}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const label = p.opponentName.toUpperCase();
        const tw = ctx.measureText(label).width + 12 * dpr;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(sx - tw / 2, sy - 44 * dpr, tw, 18 * dpr);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, sx, sy - 31 * dpr);
      }

      // lost off-road: arrow pointing back to the road
      if (loc.offset > track.width * 0.9) {
        const tp = track.points[loc.index];
        const ang = Math.atan2(tp.y - car.y, tp.x - car.x);
        const cx = W / 2 + (car.x - camX) * zoom;
        const cy = H / 2 + (car.y - camY) * zoom;
        const r = 70 * dpr;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
        ctx.rotate(ang);
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.moveTo(16 * dpr, 0);
        ctx.lineTo(-10 * dpr, -12 * dpr);
        ctx.lineTo(-4 * dpr, 0);
        ctx.lineTo(-10 * dpr, 12 * dpr);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // minimap
      const mw = 150 * dpr;
      const mh = 100 * dpr;
      const mx = W - mw - 14 * dpr;
      const my = 76 * dpr;
      const ms = Math.min(mw / (bounds.maxX - bounds.minX), mh / (bounds.maxY - bounds.minY)) * 0.85;
      const mcx = mx + mw / 2 - ((bounds.minX + bounds.maxX) / 2) * ms;
      const mcy = my + mh / 2 - ((bounds.minY + bounds.maxY) / 2) * ms;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 10 * dpr);
      ctx.fill();
      ctx.setTransform(ms, 0, 0, ms, mcx, mcy);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3 * dpr / ms;
      ctx.stroke(path);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const dot = (v: Vec, color: string, r: number) => {
        const dx = Math.max(mx + 6 * dpr, Math.min(mx + mw - 6 * dpr, mcx + v.x * ms));
        const dy = Math.max(my + 6 * dpr, Math.min(my + mh - 6 * dpr, mcy + v.y * ms));
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(dx, dy, r * dpr, 0, Math.PI * 2);
        ctx.fill();
      };
      dot(opp, OPPONENT_COLOR, 4);
      dot(car, p.accent, 5);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const hold = (k: keyof Input) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      e.preventDefault();
      (e.target as Element).setPointerCapture?.(e.pointerId);
      inputRef.current[k] = true;
    },
    onPointerUp: () => (inputRef.current[k] = false),
    onPointerCancel: () => (inputRef.current[k] = false),
    onLostPointerCapture: () => (inputRef.current[k] = false),
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
  });

  return (
    <div className="sd-race">
      <canvas ref={canvasRef} className="sd-race-canvas" />
      {touch && (
        <div className="sd-touch">
          <div className="sd-touch-group">
            <button className="sd-touch-btn" aria-label="Steer left" {...hold('left')}>◀</button>
            <button className="sd-touch-btn" aria-label="Steer right" {...hold('right')}>▶</button>
          </div>
          <div className="sd-touch-group">
            <button className="sd-touch-btn sd-brake" aria-label="Brake" {...hold('down')}>BRAKE</button>
            <button className="sd-touch-btn sd-gas" aria-label="Accelerate" {...hold('up')}>GAS</button>
          </div>
        </div>
      )}
    </div>
  );
}
