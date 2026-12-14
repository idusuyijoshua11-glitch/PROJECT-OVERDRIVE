/**
 * lanCar.tsx
 * Race cars: the garage models from lanCars.ts (your .glb files), or the
 * built-in GT (clearcoat paint, glass, rims, brakes, lights).
 * Cars face -Z. Wheels spin with speed and the fronts steer.
 */
import type { MutableRefObject } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CAR_MODEL_BASE, carSpec, type CarSpec } from "./lanCars";

/* ------------------------------------------------------------------ */
/* Garage models (see lanCars.ts)                                      */
/* ------------------------------------------------------------------ */

type Motion = { speed: number; steering: number; brake?: boolean };

type LoadedModel = { root: THREE.Object3D };

const modelCache = new Map<string, Promise<LoadedModel | null>>();

/** Load (once) and prepare a car: turned to face -Z, scaled, sat on the ground. */
export function loadCar(spec: CarSpec) {
  if (!spec.file) return Promise.resolve(null);
  const url = CAR_MODEL_BASE + spec.file;
  let p = modelCache.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      // look in /models/cars/ first, then /models/ (in case the files were copied there)
      const tryLoad = (paths: string[]) => {
        const [path, ...rest] = paths;
        new GLTFLoader().load(
          path,
          (gltf) => onLoaded(gltf),
          undefined,
          (err) => {
            if (rest.length) tryLoad(rest);
            else {
              console.warn(`[LAN] Could not load car model ${spec.file} (looked in ${CAR_MODEL_BASE} and /models/). Using the built-in car.`, err);
              resolve(null);
            }
          }
        );
      };
      const onLoaded = (gltf: { scene: THREE.Object3D }) => {
          const holder = new THREE.Group();
          holder.add(gltf.scene);
          // these models face +Z; our cars face -Z
          holder.rotation.y = spec.flip ? 0 : Math.PI;
          holder.scale.setScalar(spec.scale);
          holder.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(holder);
          const center = box.getCenter(new THREE.Vector3());
          holder.position.set(-center.x, -box.min.y, -center.z);
          const root = new THREE.Group();
          root.add(holder);
          root.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
          resolve({ root });
      };
      tryLoad([url, "/models/" + spec.file]);
    });
    modelCache.set(url, p);
  }
  return p;
}

/** Start downloading a car in the background (e.g. when it's picked in the garage). */
export const preloadCar = (id: string) => void loadCar(carSpec(id));

type Prepared = {
  object: THREE.Object3D;
  wheels: { node: THREE.Object3D; base: THREE.Quaternion; front: boolean }[];
};

function useGarageModel(spec: CarSpec, color: string) {
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  useEffect(() => {
    let alive = true;
    setPrepared(null);
    loadCar(spec).then((loaded) => {
      if (!alive || !loaded) return;
      const object = loaded.root.clone(true);
      // player colour on the paint materials only
      const paint = new Set(spec.paint);
      object.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const swap = (mat: THREE.Material) => {
          if (!paint.has(mat.name)) return mat;
          const c = mat.clone() as THREE.MeshPhysicalMaterial;
          c.color.set(spec.fixedColor ?? color);
          if (!spec.fixedColor) {
            c.metalness = Math.max(c.metalness ?? 0, 0.45);
            c.roughness = Math.min(c.roughness ?? 0.5, 0.35);
          }
          if ("clearcoat" in c) {
            c.clearcoat = 1;
            c.clearcoatRoughness = 0.06;
          }
          return c;
        };
        m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
      });
      const wheels = (spec.wheels ?? []).flatMap((name, i) => {
        const node = object.getObjectByName(name);
        return node ? [{ node, base: node.quaternion.clone(), front: i < 2 }] : [];
      });
      setPrepared({ object, wheels });
    });
    return () => {
      alive = false;
    };
  }, [spec, color]);
  return prepared;
}

/* ------------------------------------------------------------------ */
/* Built-in supercar                                                   */
/* ------------------------------------------------------------------ */

const WHEEL_R = 0.36;
const WHEEL_Z = 1.42;
const TRACK_HALF = 0.9;

/** Side-profile shape (x = length, front at -x; y = up) extruded across the car's width. */
function extrudeProfile(shape: THREE.Shape, width: number, bevel: number, taper = 0, taperFrom = 0.4) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 18,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // shape x -> world z (length), extrusion -> world x (width)
  if (taper) {
    // pull the sides in as they go up (tumblehome) and round the nose/tail in plan view
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const up = Math.max(0, y - taperFrom) * taper;
      const ends = Math.max(0, Math.abs(z) - 1.6) * 0.16;
      pos.setX(i, x * Math.max(0.55, 1 - up - ends));
    }
    pos.needsUpdate = true;
  }
  g.computeVertexNormals();
  return g;
}

function useCarGeometry() {
  return useMemo(() => {
    const body = new THREE.Shape();
    body.moveTo(-2.28, 0.2);
    body.lineTo(-2.36, 0.4);
    body.quadraticCurveTo(-2.3, 0.56, -1.7, 0.64);
    body.quadraticCurveTo(-1.2, 0.72, -0.82, 0.8);
    body.lineTo(1.2, 0.9);
    body.quadraticCurveTo(1.9, 0.93, 2.24, 0.94);
    body.lineTo(2.34, 0.62);
    body.lineTo(2.26, 0.24);
    body.lineTo(1.92, 0.2);
    body.absarc(WHEEL_Z, WHEEL_R, 0.46, 0, Math.PI, false);
    body.lineTo(-0.94, 0.2);
    body.absarc(-WHEEL_Z, WHEEL_R, 0.46, 0, Math.PI, false);
    body.lineTo(-2.28, 0.2);

    const cabin = new THREE.Shape();
    cabin.moveTo(-0.86, 0.78);
    cabin.quadraticCurveTo(-0.35, 1.08, 0.05, 1.17);
    cabin.lineTo(0.7, 1.17);
    cabin.quadraticCurveTo(1.3, 1.1, 1.72, 0.92);
    cabin.lineTo(1.2, 0.86);
    cabin.lineTo(-0.86, 0.78);

    const sill = new THREE.Shape();
    sill.moveTo(-0.92, 0.18);
    sill.lineTo(0.92, 0.18);
    sill.lineTo(0.96, 0.34);
    sill.lineTo(-0.96, 0.34);

    return {
      body: extrudeProfile(body, 1.9, 0.12, 0.28, 0.42),
      cabin: extrudeProfile(cabin, 1.5, 0.14, 0.75, 0.8),
      sill: extrudeProfile(sill, 2.02, 0.03),
    };
  }, []);
}

const sharedMats = {
  glass: new THREE.MeshPhysicalMaterial({ color: "#0a0e14", metalness: 0.3, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 }),
  carbon: new THREE.MeshStandardMaterial({ color: "#121316", metalness: 0.4, roughness: 0.45 }),
  rubber: new THREE.MeshStandardMaterial({ color: "#0d0d0e", roughness: 0.95 }),
  rim: new THREE.MeshStandardMaterial({ color: "#b9bcc2", metalness: 1, roughness: 0.22 }),
  disc: new THREE.MeshStandardMaterial({ color: "#5a5d63", metalness: 0.9, roughness: 0.4 }),
  caliper: new THREE.MeshStandardMaterial({ color: "#d1121b", metalness: 0.3, roughness: 0.35 }),
  head: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#e8f2ff", emissiveIntensity: 3, toneMapped: false }),
  tail: new THREE.MeshStandardMaterial({ color: "#ff1a1a", emissive: "#ff1a1a", emissiveIntensity: 1.6, toneMapped: false }),
};

function Wheel({ side, front, wheelRef }: { side: 1 | -1; front: boolean; wheelRef: (g: THREE.Group | null) => void }) {
  const spin = useRef<THREE.Group>(null);
  return (
    <group position={[side * TRACK_HALF, WHEEL_R, front ? -WHEEL_Z : WHEEL_Z]} ref={wheelRef}>
      {/* brake caliper doesn't spin */}
      <mesh position={[-side * 0.05, 0.12, front ? 0.12 : -0.12]} material={sharedMats.caliper}>
        <boxGeometry args={[0.08, 0.14, 0.22]} />
      </mesh>
      <group ref={spin} name="spin">
        <mesh rotation={[0, 0, Math.PI / 2]} material={sharedMats.rubber} castShadow>
          <cylinderGeometry args={[WHEEL_R, WHEEL_R, front ? 0.27 : 0.32, 28]} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[side * 0.08, 0, 0]} material={sharedMats.rim}>
          <cylinderGeometry args={[0.25, 0.25, 0.14, 24]} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[side * 0.02, 0, 0]} material={sharedMats.disc}>
          <cylinderGeometry args={[0.2, 0.2, 0.04, 24]} />
        </mesh>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} position={[side * 0.16, 0, 0]} rotation={[(i / 5) * Math.PI * 2, 0, 0]} material={sharedMats.carbon}>
            <boxGeometry args={[0.02, 0.4, 0.05]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function BuiltInCar({ color, wheelsRef, tailMat }: { color: string; wheelsRef: MutableRefObject<(THREE.Group | null)[]>; tailMat: THREE.MeshStandardMaterial }) {
  const geo = useCarGeometry();
  const paint = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 }),
    [color]
  );
  useEffect(() => () => paint.dispose(), [paint]);

  return (
    <group>
      <mesh geometry={geo.body} material={paint} castShadow receiveShadow />
      <mesh geometry={geo.cabin} material={sharedMats.glass} castShadow />
      <mesh geometry={geo.sill} material={sharedMats.carbon} />
      {/* splitter, diffuser, floor */}
      <mesh position={[0, 0.13, -2.25]} material={sharedMats.carbon}>
        <boxGeometry args={[1.9, 0.04, 0.35]} />
      </mesh>
      <mesh position={[0, 0.2, 2.2]} material={sharedMats.carbon}>
        <boxGeometry args={[1.7, 0.12, 0.3]} />
      </mesh>
      {[-0.5, -0.17, 0.17, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.24, 2.26]} material={sharedMats.carbon}>
          <boxGeometry args={[0.03, 0.18, 0.28]} />
        </mesh>
      ))}
      <mesh position={[0, 0.16, 0]} material={sharedMats.carbon}>
        <boxGeometry args={[1.8, 0.06, 4.1]} />
      </mesh>
      {/* rear wing */}
      <mesh position={[0, 1.2, 2.02]} rotation={[0.08, 0, 0]} material={sharedMats.carbon} castShadow>
        <boxGeometry args={[1.92, 0.05, 0.42]} />
      </mesh>
      {[-0.62, 0.62].map((x) => (
        <mesh key={x} position={[x, 1.04, 2.06]} material={sharedMats.carbon}>
          <boxGeometry args={[0.05, 0.3, 0.2]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.96, 1.2, 2.02]} material={sharedMats.carbon}>
          <boxGeometry args={[0.03, 0.2, 0.46]} />
        </mesh>
      ))}
      {/* lights */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.66, 0.5, -2.3]} rotation={[0, s * 0.25, 0]} material={sharedMats.head}>
          <boxGeometry args={[0.42, 0.06, 0.08]} />
        </mesh>
      ))}
      <mesh position={[0, 0.78, 2.42]} material={tailMat}>
        <boxGeometry args={[1.5, 0.045, 0.04]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.62, 0.68, 2.41]} material={tailMat}>
          <boxGeometry args={[0.34, 0.11, 0.05]} />
        </mesh>
      ))}
      {/* rear grille + exhausts */}
      <mesh position={[0, 0.46, 2.4]} material={sharedMats.carbon}>
        <boxGeometry args={[1.1, 0.22, 0.04]} />
      </mesh>
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.3, 2.36]} rotation={[Math.PI / 2, 0, 0]} material={sharedMats.rim}>
          <cylinderGeometry args={[0.065, 0.065, 0.2, 14]} />
        </mesh>
      ))}
      {/* side intakes + mirrors */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.99, 0.6, 0.65]} rotation={[0, 0, 0]} material={sharedMats.carbon}>
            <boxGeometry args={[0.04, 0.22, 0.7]} />
          </mesh>
          <mesh position={[s * 0.86, 0.94, -0.62]} material={paint}>
            <boxGeometry args={[0.2, 0.1, 0.16]} />
          </mesh>
        </group>
      ))}
      {/* wheels */}
      {([
        [-1, true],
        [1, true],
        [-1, false],
        [1, false],
      ] as [1 | -1, boolean][]).map(([side, front], i) => (
        <Wheel key={i} side={side} front={front} wheelRef={(g) => (wheelsRef.current[i] = g)} />
      ))}
    </group>
  );
}

const AXLE = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * One car. `motion` is read every frame for wheel spin, steering and brake lights.
 */
export function CarModel({ color, motion, carId }: { color: string; motion: () => Motion; carId?: string }) {
  const spec = carSpec(carId);
  const garage = useGarageModel(spec, color);
  const wheels = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const roll = useRef(0);
  const spinAngle = useRef(0);
  const tailMat = useMemo(() => sharedMats.tail.clone(), []);
  const body = useRef<THREE.Group>(null);
  const qSpin = useMemo(() => new THREE.Quaternion(), []);
  const qSteer = useMemo(() => new THREE.Quaternion(), []);

  useFrame((_, delta) => {
    const m = motion();
    const spin = (m.speed / spec.wheelRadius) * delta;
    spinAngle.current = (spinAngle.current + spin) % (Math.PI * 2);

    // built-in car
    wheels.current.forEach((w, i) => {
      if (!w) return;
      const s = w.getObjectByName("spin");
      if (s) s.rotation.x -= spin;
      if (i < 2) w.rotation.y = m.steering * 0.42;
    });
    // garage model: model space faces +Z, so forward roll is +X rotation
    if (garage) {
      qSpin.setFromAxisAngle(AXLE, spinAngle.current);
      for (const w of garage.wheels) {
        qSteer.setFromAxisAngle(UP, w.front ? m.steering * 0.42 : 0);
        w.node.quaternion.copy(qSteer).multiply(qSpin).multiply(w.base);
      }
    }
    tailMat.emissiveIntensity = m.brake ? 5 : 1.6;
    // a little body roll for weight
    const targetRoll = -m.steering * Math.min(Math.abs(m.speed) / 40, 1) * (spec.height > 2 ? 0.06 : 0.035);
    roll.current += (targetRoll - roll.current) * Math.min(1, delta * 6);
    if (body.current) body.current.rotation.z = roll.current;
  });

  return (
    <group ref={body}>
      {garage ? <primitive object={garage.object} /> : <BuiltInCar color={color} wheelsRef={wheels} tailMat={tailMat} />}
    </group>
  );
}
