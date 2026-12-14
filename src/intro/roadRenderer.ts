import { T } from './timeline';

export interface FrameInfo {
  rev: number; // 0..1 progress of the rev line
  revOpacity: number;
  shakeX: number;
  shakeY: number;
}
export interface RoadRenderer {
  start(): void;
  stop(): void;
}
interface Streak { a: number; r: number; v: number }
interface Spark { x: number; y: number; vx: number; vy: number; l: number }

/** Speed (0..19) over time since the race scene began: idle on the grid, three gear-shift pulls, impact, then settle. */
function speed(e: number): number {
  const L = e - T.launch;
  if (L < 0) return 0;
  if (L < 0.6) return (L / 0.6) * 6;
  if (L < 0.7) return 6 - (L - 0.6) * 20;
  if (L < 1.3) return 4 + ((L - 0.7) / 0.6) * 8;
  if (L < 1.4) return 12 - (L - 1.3) * 30;
  if (L < T.impact - T.launch) return 9 + ((L - 1.4) / 0.5) * 10;
  return Math.max(2, 19 - (e - T.impact) * 20);
}

export function createRoadRenderer(
  canvas: HTMLCanvasElement,
  onFrame: (f: FrameInfo) => void,
  reducedMotion: boolean,
): RoadRenderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { start() {}, stop() {} };
  let raf = 0, t0 = 0, last = 0, off = 0, w = 0, h = 0, burst = false;
  let sparks: Spark[] = [];
  const streaks: Streak[] = Array.from({ length: 110 }, () => ({
    a: Math.random() * Math.PI * 2, r: Math.random(), v: 0.5 + Math.random(),
  }));

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const frame = (now: number) => {
    const e = (now - t0) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const k = speed(e);
    const cx = w / 2, cy = h * 0.5, hz = h * 0.42, M = Math.hypot(w, h) / 2;
    const rw = Math.min(w, h * 1.1);
    const u = Math.min(w, h) / 400;
    off = (off + k * dt * 0.22) % 1;
    const hw = (s: number) => rw * (0.04 + 0.62 * s);
    const Y = (s: number) => hz + (h - hz) * s;
    const S = (v: number) => Math.pow(v, 2.2);

    ctx.globalAlpha = Math.min(1, e / 0.4);
    ctx.clearRect(0, 0, w, h);
    let g = ctx.createRadialGradient(cx, hz, 0, cx, hz, Math.max(w, h) * 0.9);
    g.addColorStop(0, `rgba(230,0,18,${0.18 + Math.min(0.5, k / 30)})`);
    g.addColorStop(1, 'rgba(230,0,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#08080a';
    ctx.fillRect(0, hz, w, h - hz);
    g = ctx.createLinearGradient(0, hz, 0, h);
    g.addColorStop(0, '#141418');
    g.addColorStop(1, '#2a2a30');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - hw(0), hz); ctx.lineTo(cx + hw(0), hz); ctx.lineTo(cx + hw(1), h); ctx.lineTo(cx - hw(1), h);
    ctx.fill();

    const N = 26; // curbs
    for (let n = 0; n < N; n++) {
      const u0 = (n / N + off) % 1, u1 = Math.min(1, u0 + 0.5 / N);
      if (u1 <= u0) continue;
      const s0 = S(u0), s1 = S(u1);
      ctx.strokeStyle = n % 2 ? '#e60012' : '#f2f2f2';
      ctx.lineWidth = 1.5 + s1 * 12;
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + sd * hw(s0), Y(s0)); ctx.lineTo(cx + sd * hw(s1), Y(s1)); ctx.stroke();
      }
    }
    const D = 12; // lane dashes
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    for (let n = 0; n < D; n++) {
      const u0 = (n / D + off) % 1, u1 = Math.min(1, u0 + 0.4 / D);
      if (u1 <= u0) continue;
      const s0 = S(u0), s1 = S(u1);
      ctx.lineWidth = 1 + s1 * 8;
      for (const ln of [-0.34, 0.34]) {
        ctx.beginPath(); ctx.moveTo(cx + ln * hw(s0), Y(s0)); ctx.lineTo(cx + ln * hw(s1), Y(s1)); ctx.stroke();
      }
    }

    if (k > 8) { // nitro streaks
      ctx.globalAlpha = Math.min(1, (k - 8) / 10);
      const hot = Math.min(1, k / 19);
      for (const p of streaks) {
        p.r += p.v * k * dt * 0.35 * (0.4 + p.r);
        if (p.r > 1.05) { p.r = 0.02; p.a = Math.random() * Math.PI * 2; }
        const r1 = p.r * M, r0 = Math.max(0, r1 - M * 0.02 * k * (0.3 + p.r));
        const c = Math.cos(p.a), s = Math.sin(p.a);
        const gg = ctx.createLinearGradient(cx + c * r0, cy + s * r0, cx + c * r1, cy + s * r1);
        gg.addColorStop(0, 'rgba(230,0,18,0)');
        gg.addColorStop(1, `rgba(255,${Math.round(70 + hot * 150)},${Math.round(60 + hot * 90)},${Math.min(0.95, 0.25 + p.r)})`);
        ctx.strokeStyle = gg;
        ctx.lineWidth = 1 + p.r * 2.2;
        ctx.beginPath(); ctx.moveTo(cx + c * r0, cy + s * r0); ctx.lineTo(cx + c * r1, cy + s * r1); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (e >= T.impact && !burst) {
      burst = true;
      for (let i = 0; i < 90; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = (3 + Math.random() * 9) * u;
        sparks.push({ x: cx, y: h * 0.56, vx: Math.cos(a) * v * 1.6, vy: Math.sin(a) * v, l: 1 });
      }
    }
    for (const q of sparks) {
      q.x += q.vx; q.y += q.vy; q.vy += 0.28 * u; q.l -= 0.014;
      if (q.l > 0) {
        ctx.strokeStyle = `rgba(255,${Math.round(120 + q.l * 110)},40,${q.l})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 1.8, q.y - q.vy * 1.8); ctx.stroke();
      }
    }
    const f = e - T.impact;
    if (f > 0 && f < 0.8) { // anamorphic flare
      const a = 1 - f / 0.8;
      const gl = ctx.createLinearGradient(0, 0, w, 0);
      gl.addColorStop(0, 'rgba(255,40,40,0)');
      gl.addColorStop(0.5, `rgba(255,235,220,${a})`);
      gl.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(0, cy * 1.02 - 2, w, 3 + a * 5);
    }

    const amp = reducedMotion ? 0 : f >= 0 && f < 0.6 ? 16 * (1 - f / 0.6) : k > 10 ? (k - 10) * 0.35 : 0;
    onFrame({
      rev: Math.min(1, Math.max(0, (e - T.launch) / (T.impact - T.launch))),
      revOpacity: e < T.launch ? 0 : e < T.impact + 0.2 ? 1 : Math.max(0, 1 - (e - T.impact - 0.2) * 3),
      shakeX: amp ? (Math.random() - 0.5) * amp : 0,
      shakeY: amp ? (Math.random() - 0.5) * amp : 0,
    });
    raf = requestAnimationFrame(frame);
  };

  return {
    start() {
      resize();
      window.addEventListener('resize', resize);
      t0 = last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      sparks = [];
    },
  };
}
