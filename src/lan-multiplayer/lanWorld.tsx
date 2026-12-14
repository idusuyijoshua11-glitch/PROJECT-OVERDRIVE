/**
 * lanWorld.tsx
 * Makes the circuit look real: physical sky, reflections, sun shadows that
 * follow your car, painted asphalt/grass/gravel textures, rubbered-in racing
 * line and skid marks, trees, crowds, trackside ad boards, floodlights and a
 * city skyline. All textures are drawn in code, so nothing to download.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky, Stars } from "@react-three/drei";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { sampleAt, type Track } from "./lanTrack";

export type TimeOfDay = "day" | "night" | "sunset";

/* ------------------------------------------------------------------ */
/* Procedural textures                                                 */
/* ------------------------------------------------------------------ */

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, palette: string[], size = 1.6) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = palette[(Math.random() * palette.length) | 0];
    const s = Math.random() * size + 0.4;
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

export function useSurfaceTextures(night: boolean) {
  return useMemo(() => {
    const asphalt = canvasTexture(512, 512, (ctx) => {
      ctx.fillStyle = night ? "#2a2c31" : "#3b3e44";
      ctx.fillRect(0, 0, 512, 512);
      speckle(ctx, 512, 512, 60000, ["#2c2e33", "#45484e", "#50535a", "#34363b", "#26282c", "#5b5e65"]);
      // tar seams
      ctx.strokeStyle = "rgba(10,10,12,0.35)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        let x = Math.random() * 512;
        ctx.moveTo(x, 0);
        for (let y = 0; y < 512; y += 32) {
          x += (Math.random() - 0.5) * 18;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    });
    asphalt.repeat.set(4, 2.5);

    const asphaltRough = canvasTexture(
      256,
      256,
      (ctx) => {
        ctx.fillStyle = "#d8d8d8";
        ctx.fillRect(0, 0, 256, 256);
        speckle(ctx, 256, 256, 14000, ["#9a9a9a", "#ffffff", "#bdbdbd"]);
      },
      false
    );
    asphaltRough.repeat.set(4, 2.5);

    const grass = canvasTexture(256, 256, (ctx) => {
      // mowing stripes
      ctx.fillStyle = night ? "#16301a" : "#3f7a2e";
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = night ? "#132a16" : "#4a8a35";
      ctx.fillRect(0, 128, 256, 128);
      speckle(
        ctx,
        256,
        256,
        16000,
        night ? ["#0f2412", "#1c3a20", "#12281a"] : ["#356b27", "#55973c", "#2f6223", "#5fa344", "#406f2c"],
        1.4
      );
    });
    grass.repeat.set(90, 90);

    const gravel = canvasTexture(256, 256, (ctx) => {
      ctx.fillStyle = "#9a8a6b";
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 256, 20000, ["#7d6f55", "#b3a283", "#8a7a5e", "#c2b393", "#6e624b"], 2.4);
    });
    gravel.repeat.set(1, 3);

    const concrete = canvasTexture(256, 256, (ctx) => {
      ctx.fillStyle = "#8d9096";
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 256, 12000, ["#7b7e84", "#a0a3a8", "#86898f"]);
    });
    concrete.repeat.set(1, 3);

    return { asphalt, asphaltRough, grass, gravel, concrete };
  }, [night]);
}

const crowdTexture = () =>
  canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#1b1c22";
    ctx.fillRect(0, 0, 512, 256);
    const shirts = ["#d71920", "#f2f2f2", "#1f6fd1", "#ffcc33", "#2ea24a", "#ff7a1a", "#8f45d6", "#111", "#e94f9b"];
    for (let row = 0; row < 16; row++) {
      for (let x = 0; x < 512; x += 7 + Math.random() * 3) {
        if (Math.random() < 0.12) continue;
        const y = row * 16 + 6;
        ctx.fillStyle = shirts[(Math.random() * shirts.length) | 0];
        ctx.fillRect(x, y + 4, 5, 7);
        ctx.fillStyle = ["#3b2416", "#6b4428", "#8d5a37", "#2a1a10"][(Math.random() * 4) | 0];
        ctx.beginPath();
        ctx.arc(x + 2.5, y + 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

/** Invented sponsors. */
const ADS: { text: string; bg: string; fg: string }[] = [
  { text: "OVERDRIVE", bg: "#d71920", fg: "#ffffff" },
  { text: "EKO OIL", bg: "#111317", fg: "#ffcc33" },
  { text: "LAGOS MOTORSPORT", bg: "#f2f2f2", fg: "#111317" },
  { text: "NAIJA ENERGY", bg: "#0d6b3a", fg: "#ffffff" },
  { text: "TURBO MALT", bg: "#1f3f8f", fg: "#ffd34d" },
  { text: "LAN PARTY", bg: "#141414", fg: "#ff2a2a" },
];

const adTexture = (ad: (typeof ADS)[number]) =>
  canvasTexture(1024, 128, (ctx) => {
    ctx.fillStyle = ad.bg;
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = ad.fg;
    ctx.font = "italic 900 86px Arial Black, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ad.text, 512, 68);
    ctx.fillRect(0, 0, 1024, 6);
    ctx.fillRect(0, 122, 1024, 6);
  });

const windowTexture = (night: boolean) =>
  canvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = night ? "#07080b" : "#2b3038";
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 8; y < 512; y += 22) {
      for (let x = 8; x < 256; x += 20) {
        const lit = night ? Math.random() < 0.38 : false;
        ctx.fillStyle = lit
          ? ["#ffd98a", "#fff1c4", "#ffc766", "#cfe6ff"][(Math.random() * 4) | 0]
          : night
            ? "#101319"
            : ["#5d7891", "#6f8aa3", "#4a6378", "#87a2ba"][(Math.random() * 4) | 0];
        ctx.fillRect(x, y, 13, 14);
      }
    }
  });

/* ------------------------------------------------------------------ */
/* Sky, sun, reflections                                               */
/* ------------------------------------------------------------------ */

export function Atmosphere({ timeOfDay, focus }: { timeOfDay: TimeOfDay; focus: () => { x: number; z: number } }) {
  const { gl, scene } = useThree();
  const night = timeOfDay === "night";
  const sunset = timeOfDay === "sunset";
  const sun = useRef<THREE.DirectionalLight>(null);

  const sunDir = useMemo(
    () => (night ? new THREE.Vector3(-0.4, 0.75, -0.5) : sunset ? new THREE.Vector3(-0.85, 0.12, 0.5) : new THREE.Vector3(0.45, 0.8, 0.4)).normalize(),
    [night, sunset]
  );

  // image-based reflections for paint, glass and metal
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    const s = scene as THREE.Scene & { environmentIntensity?: number };
    if ("environmentIntensity" in s) s.environmentIntensity = night ? 0.22 : sunset ? 0.55 : 0.75;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = night ? 1.1 : sunset ? 0.95 : 0.85;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, night, sunset]);

  // sun follows the car so shadows stay sharp everywhere on track
  useFrame(() => {
    const l = sun.current;
    if (!l) return;
    const f = focus();
    l.position.set(f.x + sunDir.x * 140, sunDir.y * 140, f.z + sunDir.z * 140);
    l.target.position.set(f.x, 0, f.z);
    l.target.updateMatrixWorld();
  });

  const fogColor = night ? "#05070e" : sunset ? "#d9946d" : "#cddbe7";

  return (
    <>
      {night ? (
        <>
          <color attach="background" args={["#03050c"]} />
          <Stars radius={600} depth={120} count={5000} factor={5} saturation={0} fade />
        </>
      ) : (
        <Sky
          distance={1500}
          sunPosition={sunDir.clone().multiplyScalar(100).toArray() as [number, number, number]}
          turbidity={sunset ? 9 : 5}
          rayleigh={sunset ? 3.2 : 1.1}
          mieCoefficient={0.006}
          mieDirectionalG={0.82}
        />
      )}
      <fog attach="fog" args={[fogColor, night ? 70 : 140, night ? 360 : 620]} />
      <hemisphereLight args={[night ? "#5a6aa8" : sunset ? "#ffcfa8" : "#e4f0ff", night ? "#141419" : "#3d4a2c", night ? 0.55 : sunset ? 0.5 : 0.65]} />
      <directionalLight
        ref={sun}
        color={night ? "#a9b8ff" : sunset ? "#ffad6b" : "#fff6e8"}
        intensity={night ? 0.35 : sunset ? 2.2 : 3.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={320}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Racing line + skid marks                                            */
/* ------------------------------------------------------------------ */

export function RubberMarks({ track }: { track: Track }) {
  const marks = useMemo(() => {
    const n = track.samples.length;
    const out: { x: number; z: number; yaw: number; len: number }[] = [];
    let seed = 17;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < n; i += 6) {
      const a = track.samples[(i - 12 + n) % n];
      const b = track.samples[(i + 12) % n];
      const bend = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
      if (bend < 0.35) continue;
      const s = track.samples[i];
      const count = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < count; k++) {
        const lat = (rnd() - 0.5) * track.halfWidth * 1.3;
        out.push({ x: s.x + s.nx * lat, z: s.z + s.nz * lat, yaw: Math.atan2(s.tx, -s.tz) + (rnd() - 0.5) * 0.25, len: 4 + rnd() * 9 });
      }
    }
    return out;
  }, [track]);

  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    marks.forEach((mk, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -mk.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
      m.compose(new THREE.Vector3(mk.x, 0.026, mk.z), q, new THREE.Vector3(0.28, mk.len, 1));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [marks]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, Math.max(marks.length, 1)]}>
      <planeGeometry />
      <meshBasicMaterial color="#050505" transparent opacity={0.32} depthWrite={false} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Trees (palms + broadleaf)                                           */
/* ------------------------------------------------------------------ */

export function Trees({ items, night }: { items: { x: number; z: number; s: number }[]; night: boolean }) {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const fronds = useRef<THREE.InstancedMesh>(null);
  const canopy = useRef<THREE.InstancedMesh>(null);
  const FRONDS = 8;

  const palms = items.filter((_, i) => i % 3 !== 0);
  const broad = items.filter((_, i) => i % 3 === 0);

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let t = 0;
    items.forEach((it, i) => {
      const h = (i % 3 === 0 ? 4 : 7.5) * it.s;
      m.compose(new THREE.Vector3(it.x, h / 2, it.z), q.identity(), new THREE.Vector3(it.s, h / 6, it.s));
      trunk.current?.setMatrixAt(t++, m);
    });
    palms.forEach((p, i) => {
      const top = 7.5 * p.s;
      for (let k = 0; k < FRONDS; k++) {
        const yaw = (k / FRONDS) * Math.PI * 2 + i;
        const qYaw = new THREE.Quaternion().setFromAxisAngle(up, yaw);
        const qDroop = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.55 + (k % 2) * 0.3);
        q.copy(qYaw).multiply(qDroop);
        const off = new THREE.Vector3(0, 0, 1.4 * p.s).applyQuaternion(qYaw);
        m.compose(new THREE.Vector3(p.x + off.x * 0.6, top - 0.2, p.z + off.z * 0.6), q, new THREE.Vector3(p.s, p.s, p.s));
        fronds.current?.setMatrixAt(i * FRONDS + k, m);
      }
    });
    broad.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, 5.2 * b.s, b.z), q.setFromAxisAngle(up, i), new THREE.Vector3(2.6 * b.s, 2.2 * b.s, 2.6 * b.s));
      canopy.current?.setMatrixAt(i, m);
    });
    for (const r of [trunk, fronds, canopy]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [items, palms, broad]);

  const leaf = night ? "#173a1e" : "#2f6b2a";
  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, Math.max(items.length, 1)]} castShadow>
        <cylinderGeometry args={[0.16, 0.28, 6, 7]} />
        <meshStandardMaterial color="#6b5440" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={fronds} args={[undefined, undefined, Math.max(palms.length * FRONDS, 1)]} castShadow>
        <boxGeometry args={[0.7, 0.04, 3.2]} />
        <meshStandardMaterial color={leaf} roughness={0.85} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={canopy} args={[undefined, undefined, Math.max(broad.length, 1)]} castShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color={night ? "#1a3a1f" : "#3a7a33"} roughness={0.9} flatShading />
      </instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Grandstand with crowd                                               */
/* ------------------------------------------------------------------ */

export function Grandstand({ x, z, yaw, len }: { x: number; z: number; yaw: number; len: number }) {
  const crowd = useMemo(() => {
    const t = crowdTexture();
    t.repeat.set(len / 10, 1);
    return t;
  }, [len]);
  useEffect(() => () => crowd.dispose(), [crowd]);
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* sloped seating with crowd, rising away from the track */}
      <mesh position={[4, 3.2, 0]} rotation={[0, 0, 0.62]} castShadow receiveShadow>
        <boxGeometry args={[9.5, 0.3, len]} />
        <meshStandardMaterial map={crowd} roughness={0.9} />
      </mesh>
      <mesh position={[8, 3.2, 0]} castShadow>
        <boxGeometry args={[1, 6.4, len]} />
        <meshStandardMaterial color="#2b2d33" roughness={0.8} />
      </mesh>
      {/* roof */}
      <mesh position={[4.5, 9.3, 0]} rotation={[0, 0, -0.08]} castShadow>
        <boxGeometry args={[10, 0.25, len + 2]} />
        <meshStandardMaterial color="#e9e9ea" metalness={0.4} roughness={0.4} />
      </mesh>
      {[-len / 2 + 1, 0, len / 2 - 1].map((zz) => (
        <mesh key={zz} position={[8.2, 4.8, zz]}>
          <cylinderGeometry args={[0.18, 0.18, 9.6, 8]} />
          <meshStandardMaterial color="#9a9ca2" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[-0.1, 0.6, 0]}>
        <boxGeometry args={[0.3, 1.2, len]} />
        <meshStandardMaterial color="#d71920" />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ad boards along the left wall                                       */
/* ------------------------------------------------------------------ */

export function AdBoards({ track, skip }: { track: Track; skip?: (u: number) => boolean }) {
  const mats = useMemo(
    () => ADS.map((ad) => new THREE.MeshStandardMaterial({ map: adTexture(ad), roughness: 0.6 })),
    []
  );
  useEffect(() => () => mats.forEach((m) => (m.map?.dispose(), m.dispose())), [mats]);

  const boards = useMemo(() => {
    const out: { x: number; z: number; yaw: number; ad: number }[] = [];
    const n = track.samples.length;
    const off = track.halfWidth + track.runoff + 0.55;
    for (let i = 10, k = 0; i < n; i += 34, k++) {
      if (skip?.(i / n)) continue;
      const s = track.samples[i];
      out.push({ x: s.x + s.nx * off, z: s.z + s.nz * off, yaw: Math.atan2(-s.nx, -s.nz), ad: k % ADS.length });
    }
    return out;
  }, [track, skip]);

  return (
    <group>
      {boards.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
          <mesh position={[0, 1.65, 0]} material={mats[b.ad]}>
            <planeGeometry args={[7.5, 0.95]} />
          </mesh>
          <mesh position={[0, 1.65, -0.06]}>
            <boxGeometry args={[7.6, 1.05, 0.1]} />
            <meshStandardMaterial color="#1a1a1d" />
          </mesh>
          {[-3.4, 3.4].map((x) => (
            <mesh key={x} position={[x, 0.6, -0.08]}>
              <boxGeometry args={[0.1, 1.2, 0.1]} />
              <meshStandardMaterial color="#444" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Floodlights                                                         */
/* ------------------------------------------------------------------ */

export function Floodlights({ track, night }: { track: Track; night: boolean }) {
  const towers = useMemo(
    () =>
      Array.from({ length: 10 }, (_, k) => {
        const u = track.startU + k / 10 + 0.03;
        const s = sampleAt(track, u);
        const off = track.halfWidth + track.runoff + 5;
        return {
          x: s.x + s.nx * off,
          z: s.z + s.nz * off,
          yaw: Math.atan2(-s.nx, -s.nz),
          tx: s.x,
          tz: s.z,
          lit: night && k % 2 === 0,
        };
      }),
    [track, night]
  );
  return (
    <group>
      {towers.map((t, i) => (
        <group key={i}>
          <group position={[t.x, 0, t.z]} rotation={[0, t.yaw, 0]}>
            <mesh position={[0, 11, 0]} castShadow>
              <cylinderGeometry args={[0.22, 0.4, 22, 8]} />
              <meshStandardMaterial color="#8d9096" metalness={0.7} roughness={0.4} />
            </mesh>
            <mesh position={[0, 22.4, 0.4]} rotation={[0.5, 0, 0]}>
              <boxGeometry args={[4, 2, 0.3]} />
              <meshStandardMaterial color="#202226" />
            </mesh>
            <mesh position={[0, 22.4, 0.57]} rotation={[0.5, 0, 0]}>
              <planeGeometry args={[3.7, 1.7]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#f4f7ff"
                emissiveIntensity={night ? 4 : 0.2}
                toneMapped={!night}
              />
            </mesh>
          </group>
          {t.lit && <FloodSpot x={t.x} z={t.z} tx={t.tx} tz={t.tz} />}
        </group>
      ))}
    </group>
  );
}

function FloodSpot({ x, z, tx, tz }: { x: number; z: number; tx: number; tz: number }) {
  const ref = useRef<THREE.SpotLight>(null);
  useEffect(() => {
    const l = ref.current;
    if (!l) return;
    l.target.position.set(tx, 0, tz);
    l.target.updateMatrixWorld();
  }, [tx, tz]);
  return (
    <spotLight
      ref={ref}
      position={[x, 22, z]}
      angle={0.75}
      penumbra={0.7}
      intensity={1600}
      distance={85}
      decay={1.6}
      color="#eef3ff"
    />
  );
}

/* ------------------------------------------------------------------ */
/* City skyline on the horizon                                         */
/* ------------------------------------------------------------------ */

export function Skyline({ track, night }: { track: Track; night: boolean }) {
  const map = useMemo(() => {
    const t = windowTexture(night);
    t.repeat.set(2, 3);
    return t;
  }, [night]);
  useEffect(() => () => map.dispose(), [map]);

  const items = useMemo(() => {
    const cx = (track.bounds.minX + track.bounds.maxX) / 2;
    const cz = (track.bounds.minZ + track.bounds.maxZ) / 2;
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    return Array.from({ length: 70 }, (_, i) => {
      const a = (i / 70) * Math.PI * 2 + rnd() * 0.05;
      const r = 330 + rnd() * 140;
      return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, w: 18 + rnd() * 30, d: 18 + rnd() * 30, h: 25 + rnd() * rnd() * 120, yaw: rnd() * Math.PI };
    });
  }, [track]);

  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    items.forEach((b, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <boxGeometry />
      <meshStandardMaterial
        map={map}
        emissiveMap={night ? map : null}
        emissive={night ? "#ffffff" : "#000000"}
        emissiveIntensity={night ? 1.2 : 0}
        roughness={0.6}
        metalness={0.2}
      />
    </instancedMesh>
  );
}

/** Building facade texture (city blocks on the street circuit). */
export function useWindowTexture(night: boolean) {
  const t = useMemo(() => {
    const tex = windowTexture(night);
    tex.repeat.set(1, 2);
    return tex;
  }, [night]);
  useEffect(() => () => t.dispose(), [t]);
  return t;
}
