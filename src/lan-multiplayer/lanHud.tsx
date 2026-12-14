/**
 * lanHud.tsx
 * Neon race HUD: RPM/gear gauge with nitro arc (bottom-left), speedometer with
 * hydration arc and drive indicator (bottom-right), and an objective list
 * (top-right). The gauges animate every frame straight from the car state,
 * so needles stay smooth without re-rendering React.
 */
import { useEffect, useMemo, useRef } from "react";

export type GaugeState = {
  /** m/s, negative when reversing */
  speed: number;
  nitro: boolean;
  nitroTank: number; // 0..1
  hydration: number; // 0..100
  bottle: number; // 0..100
  inPit: boolean;
  limiter: boolean;
};

/* ------------------------------------------------------------------ */
/* Geometry helpers (SVG angles: 0° = right, clockwise)                */
/* ------------------------------------------------------------------ */

const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

function arc(cx: number, cy: number, r: number, from: number, to: number) {
  const [x0, y0] = pt(cx, cy, r, from);
  const [x1, y1] = pt(cx, cy, r, to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  const sweep = to > from ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const START = 135;
const LEDS = 15;
const SWEEP = 270;

/* ------------------------------------------------------------------ */
/* Simulated gearbox: 7 gears from the car's speed                     */
/* ------------------------------------------------------------------ */

const GEAR_TOP = [0, 9, 16, 23, 30, 37, 45, 70]; // m/s top of each gear

export function gearbox(speed: number) {
  const v = Math.abs(speed);
  if (speed < -0.5) return { gear: "R", rpm: 1200 + Math.min(v / 10, 1) * 5000 };
  if (v < 0.4) return { gear: "N", rpm: 900 };
  let g = 1;
  while (g < 7 && v > GEAR_TOP[g]) g++;
  const lo = GEAR_TOP[g - 1];
  const hi = GEAR_TOP[g];
  const f = Math.min(1, (v - lo) / (hi - lo));
  return { gear: String(g), rpm: 2600 + f * 6200 };
}

/* ------------------------------------------------------------------ */
/* Segmented side arc (nitro / hydration)                              */
/* ------------------------------------------------------------------ */

function useSegments(count: number) {
  return useRef<(SVGPathElement | null)[]>(Array(count).fill(null));
}

function SideArc({
  cx,
  cy,
  r,
  from,
  to,
  count,
  segRef,
  className,
}: {
  cx: number;
  cy: number;
  r: number;
  from: number;
  to: number;
  count: number;
  segRef: ReturnType<typeof useSegments>;
  className: string;
}) {
  const step = (to - from) / count;
  return (
    <g className={className}>
      <path d={arc(cx, cy, r + 7, from - 2, to + 2)} className="lh-arc-frame" />
      {Array.from({ length: count }, (_, i) => (
        <path
          key={i}
          ref={(el) => (segRef.current[i] = el)}
          d={arc(cx, cy, r, from + i * step + 0.8, from + (i + 1) * step - 0.8)}
          className="lh-seg"
        />
      ))}
    </g>
  );
}

const fillSegments = (segs: (SVGPathElement | null)[], frac: number, warnBelow = -1) => {
  const lit = Math.round(frac * segs.length);
  segs.forEach((s, i) => {
    if (!s) return;
    // segments fill from the bottom of the arc upwards
    const on = segs.length - 1 - i < lit;
    s.classList.toggle("is-on", on);
    s.classList.toggle("is-warn", on && frac < warnBelow);
  });
};

/* ------------------------------------------------------------------ */
/* Left: RPM + gear, nitro arc                                         */
/* ------------------------------------------------------------------ */

export function RpmGauge({ read }: { read: () => GaugeState }) {
  const fill = useRef<SVGPathElement>(null);
  const red = useRef<SVGPathElement>(null);
  const needle = useRef<SVGGElement>(null);
  const gearPrev = useRef<SVGTextElement>(null);
  const gearNow = useRef<SVGTextElement>(null);
  const gearNext = useRef<SVGTextElement>(null);
  const rpmText = useRef<SVGTextElement>(null);
  const segs = useSegments(12);
  const rpmSmooth = useRef(900);
  const leds = useRef<(SVGCircleElement | null)[]>([]);

  const ticks = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => {
        const deg = START + (i / 45) * SWEEP;
        const major = i % 5 === 0;
        const [x0, y0] = pt(100, 100, major ? 66 : 70, deg);
        const [x1, y1] = pt(100, 100, 76, deg);
        const [lx, ly] = pt(100, 100, 55, deg);
        return { x0, y0, x1, y1, lx, ly, major, label: i / 5, hot: i >= 37 };
      }),
    []
  );

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = read();
      const { gear, rpm } = gearbox(s.speed);
      const target = s.limiter ? Math.min(rpm, 5200) : rpm;
      rpmSmooth.current += (target - rpmSmooth.current) * Math.min(1, dt * 12);
      const f = Math.min(1, rpmSmooth.current / 9000);
      fill.current?.setAttribute("stroke-dasharray", `${(f * 100).toFixed(2)} 100`);
      red.current?.classList.toggle("is-on", f > 0.82);
      needle.current?.setAttribute("transform", `rotate(${(START + f * SWEEP).toFixed(2)} 100 100)`);
      if (gearNow.current && gearNow.current.textContent !== gear) {
        const n = Number(gear);
        gearNow.current.textContent = gear;
        if (gearPrev.current) gearPrev.current.textContent = n > 1 ? String(n - 1) : gear === "R" ? "" : n === 1 ? "N" : "";
        if (gearNext.current) gearNext.current.textContent = n && n < 7 ? String(n + 1) : gear === "N" ? "1" : "";
      }
      if (rpmText.current) rpmText.current.textContent = String(Math.round(rpmSmooth.current / 100) * 100);
      // F1-style shift lights: green -> red -> blue, all flash blue at the limit
      const shift = Math.max(0, (f - 0.6) / 0.33);
      const lit = Math.round(Math.min(1, shift) * LEDS);
      const flash = f > 0.94 && Math.floor(now / 70) % 2 === 0;
      leds.current.forEach((el, i) => {
        if (!el) return;
        el.setAttribute("class", `lh-led lh-led--${i < 5 ? "g" : i < 10 ? "r" : "b"} ${f > 0.94 ? (flash ? "is-on lh-led--max" : "") : i < lit ? "is-on" : ""}`);
      });
      fillSegments(segs.current, s.nitroTank, 0.2);
      segs.current.forEach((el) => el?.classList.toggle("is-boost", s.nitro));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [read, segs]);

  return (
    <svg className="lh-gauge lh-gauge--rpm" viewBox="0 -34 240 234" aria-label="RPM and gear">
      <defs>
        <linearGradient id="lh-bezel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset="0.35" stopColor="#7d8189" />
          <stop offset="0.55" stopColor="#2b2d31" />
          <stop offset="0.8" stopColor="#a7abb3" />
          <stop offset="1" stopColor="#3a3c41" />
        </linearGradient>
        <pattern id="lh-carbon" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#121316" />
          <rect width="3" height="3" fill="#1b1d21" />
          <rect x="3" y="3" width="3" height="3" fill="#1b1d21" />
        </pattern>
        <linearGradient id="lh-rpm-grad" x1="0" x2="1" y1="1" y2="0">
          <stop offset="0" stopColor="#ff8a1f" />
          <stop offset="0.7" stopColor="#ff4a1f" />
          <stop offset="1" stopColor="#ff1f3d" />
        </linearGradient>
        <radialGradient id="lh-core" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="rgba(40,10,10,0.85)" />
          <stop offset="1" stopColor="rgba(5,5,8,0.55)" />
        </radialGradient>
      </defs>

      {/* shift lights */}
      <rect x="14" y="-30" width="172" height="20" rx="10" className="lh-led-bar" />
      {Array.from({ length: LEDS }, (_, i) => (
        <circle key={i} ref={(el) => (leds.current[i] = el)} cx={24 + i * 10.85} cy={-20} r={3.8} className={`lh-led lh-led--${i < 5 ? "g" : i < 10 ? "r" : "b"}`} />
      ))}

      <circle cx="100" cy="100" r="93" className="lh-bezel" />
      <circle cx="100" cy="100" r="88" fill="url(#lh-carbon)" />
      <circle cx="100" cy="100" r="88" fill="url(#lh-core)" className="lh-ring" />
      <path d={arc(100, 100, 82, START, START + SWEEP)} className="lh-track" />
      <path ref={fill} d={arc(100, 100, 82, START, START + SWEEP)} pathLength={100} className="lh-fill" stroke="url(#lh-rpm-grad)" strokeDasharray="0 100" />
      <path ref={red} d={arc(100, 100, 89, START + SWEEP * 0.82, START + SWEEP)} className="lh-redline" />

      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={t.x0} y1={t.y0} x2={t.x1} y2={t.y1} className={`lh-tick ${t.major ? "is-major" : ""} ${t.hot ? "is-hot" : ""}`} />
          {t.major && (
            <text x={t.lx} y={t.ly + 3} className={`lh-tick-label ${t.hot ? "is-hot" : ""}`}>
              {t.label}
            </text>
          )}
        </g>
      ))}

      <g ref={needle} transform={`rotate(${START} 100 100)`}>
        <line x1="100" y1="100" x2="170" y2="100" className="lh-needle" />
      </g>
      <circle cx="100" cy="100" r="30" className="lh-hub" />

      {/* gear strip: prev  CURRENT  next */}
      <text ref={gearPrev} x="78" y="106" className="lh-gear-side" />
      <text ref={gearNow} x="100" y="111" className="lh-gear">
        N
      </text>
      <text ref={gearNext} x="122" y="106" className="lh-gear-side">
        1
      </text>
      <text x="100" y="126" className="lh-caption">
        GEAR
      </text>
      <text ref={rpmText} x="100" y="150" className="lh-small">
        900
      </text>
      <text x="100" y="160" className="lh-caption">
        RPM
      </text>

      {/* nitro side arc */}
      <SideArc cx={100} cy={100} r={108} from={-42} to={42} count={12} segRef={segs} className="lh-side lh-side--nitro" />
      <text x="222" y="156" className="lh-side-label lh-side-label--nitro">
        N₂O
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Right: speed, hydration arc, drive box                              */
/* ------------------------------------------------------------------ */

export function SpeedGauge({ read }: { read: () => GaugeState }) {
  const fill = useRef<SVGPathElement>(null);
  const speedText = useRef<SVGTextElement>(null);
  const drive = useRef<SVGTextElement>(null);
  const driveBox = useRef<SVGRectElement>(null);
  const hydText = useRef<SVGTextElement>(null);
  const segs = useSegments(12);
  const shown = useRef(0);
  const MAX_KMH = 240;

  const labels = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const deg = 180 + (i / 6) * SWEEP;
        const [x, y] = pt(140, 100, 58, deg);
        return { v: i * 40, x, y };
      }),
    []
  );
  const ticks = useMemo(
    () =>
      Array.from({ length: 61 }, (_, i) => {
        const deg = 140 + 40 + (i / 60) * SWEEP;
        const major = i % 5 === 0;
        const [x0, y0] = pt(140, 100, major ? 70 : 73, deg);
        const [x1, y1] = pt(140, 100, 77, deg);
        return { x0, y0, x1, y1, major };
      }),
    []
  );

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = read();
      const kmh = Math.abs(s.speed) * 3.6;
      shown.current += (kmh - shown.current) * Math.min(1, dt * 14);
      const f = Math.min(1, shown.current / MAX_KMH);
      fill.current?.setAttribute("stroke-dasharray", `${(f * 100).toFixed(2)} 100`);
      if (speedText.current) speedText.current.textContent = String(Math.round(shown.current));
      const mode = s.limiter ? "PIT" : s.speed < -0.5 ? "R" : Math.abs(s.speed) < 0.4 ? "N" : "D";
      if (drive.current && drive.current.textContent !== mode) drive.current.textContent = mode;
      driveBox.current?.classList.toggle("is-pit", s.limiter);
      fillSegments(segs.current, s.hydration / 100, 0.4);
      if (hydText.current) hydText.current.textContent = `${Math.round(s.hydration)}%`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [read, segs]);

  return (
    <svg className="lh-gauge lh-gauge--speed" viewBox="0 0 240 200" aria-label="Speed">
      <defs>
        <linearGradient id="lh-spd-grad" x1="0" x2="1">
          <stop offset="0" stopColor="#ff5a1f" />
          <stop offset="1" stopColor="#ff1f3d" />
        </linearGradient>
        <linearGradient id="lh-bezel2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset="0.35" stopColor="#7d8189" />
          <stop offset="0.55" stopColor="#2b2d31" />
          <stop offset="0.8" stopColor="#a7abb3" />
          <stop offset="1" stopColor="#3a3c41" />
        </linearGradient>
        <radialGradient id="lh-core2" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="rgba(40,10,10,0.85)" />
          <stop offset="1" stopColor="rgba(5,5,8,0.55)" />
        </radialGradient>
      </defs>

      <circle cx="140" cy="100" r="93" className="lh-bezel" />
      <circle cx="140" cy="100" r="88" fill="url(#lh-carbon)" />
      <circle cx="140" cy="100" r="88" fill="url(#lh-core2)" className="lh-ring" />
      <path d={arc(140, 100, 83, 180, 180 + SWEEP)} className="lh-track lh-track--thick" />
      <path
        ref={fill}
        d={arc(140, 100, 83, 180, 180 + SWEEP)}
        pathLength={100}
        className="lh-fill lh-fill--thick"
        stroke="url(#lh-spd-grad)"
        strokeDasharray="0 100"
      />
      {ticks.map((t, i) => (
        <line key={i} x1={t.x0} y1={t.y0} x2={t.x1} y2={t.y1} className={`lh-tick ${t.major ? "is-major" : ""}`} />
      ))}
      {labels.map((l) => (
        <text key={l.v} x={l.x} y={l.y + 3} className="lh-tick-label">
          {l.v}
        </text>
      ))}

      <circle cx="140" cy="100" r="44" className="lh-core-ring" />
      <circle cx="140" cy="100" r="38" className="lh-core-ring lh-core-ring--inner" />
      <text ref={speedText} x="140" y="112" className="lh-speed">
        0
      </text>
      <text x="140" y="130" className="lh-caption">
        KM/H
      </text>

      {/* drive mode box */}
      <rect ref={driveBox} x="26" y="88" width="30" height="24" rx="3" className="lh-drive-box" />
      <text ref={drive} x="41" y="105" className="lh-drive">
        N
      </text>

      {/* hydration side arc */}
      <SideArc cx={140} cy={100} r={108} from={138} to={222} count={12} segRef={segs} className="lh-side lh-side--hydra" />
      <text x="16" y="44" className="lh-side-label lh-side-label--hydra">
        💧
      </text>
      <text ref={hydText} x="20" y="168" className="lh-side-value">
        100%
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Objective list (top-right), like a mission tracker                  */
/* ------------------------------------------------------------------ */

export type Objective = {
  id: string;
  text: string;
  state: "done" | "active" | "warn" | "danger" | "info";
};

export function Objectives({ title, items }: { title: string; items: Objective[] }) {
  return (
    <div className="lh-obj" aria-live="polite">
      <strong className="lh-obj-title">{title}</strong>
      <ul>
        {items.map((o) => (
          <li key={o.id} className={`lh-obj-item lh-obj-item--${o.state}`}>
            <i aria-hidden="true">{o.state === "done" ? "✓" : o.state === "danger" ? "■" : "▲"}</i>
            <span>{o.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
