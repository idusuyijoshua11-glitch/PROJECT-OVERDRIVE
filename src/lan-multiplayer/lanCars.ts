/**
 * lanCars.ts
 * The garage: every car a player can pick. Models live in
 *   public/models/cars/<file>
 * (served at /models/cars/<file>). Add a car by dropping a .glb there and
 * adding an entry below; the server only needs the id in its CAR_IDS list.
 */

export type CarId =
  | "gt"
  | "hypercar"
  | "track-day-coupe"
  | "drag-coupe"
  | "electric-sports-saloon"
  | "executive-sedan"
  | "classic-v8-fastback"
  | "mid-engine-sports-coupe"
  | "pocket-rocket-hatch"
  | "super-saloon"
  | "targa-sports-car"
  | "v12-grand-coupe"
  | "widebody-drift-coupe"
  | "danfo"
  | "keke";

export type CarSpec = {
  id: CarId;
  name: string;
  tagline: string;
  /** .glb under /models/cars/, or null for the built-in GT */
  file: string | null;
  /** materials that take the player's colour (others keep their look) */
  paint: string[];
  /** paint these materials a fixed colour instead of the player's (e.g. danfo yellow) */
  fixedColor?: string;
  /** model scale (these models are already in metres) */
  scale: number;
  /** turn the model round if its nose points the wrong way */
  flip: boolean;
  /** node names of the wheels (front-left, front-right, rear-left, rear-right) */
  wheels: [string, string, string, string] | null;
  wheelRadius: number;
  /** rough size, used for the camera */
  length: number;
  height: number;
  /** handling multipliers (1 = the built-in GT) */
  top: number;
  accel: number;
  grip: number;
  /** 0..5 bars shown in the garage */
  bars: { speed: number; accel: number; handling: number };
};

const STD_WHEELS: [string, string, string, string] = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"];

export const CARS: CarSpec[] = [
  {
    id: "hypercar",
    name: "Hypercar",
    tagline: "Top speed king. Mid-engine, all attitude.",
    file: "hypercar.glb",
    paint: ["Paint_Lava"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.34,
    length: 4.5,
    height: 1.4,
    top: 1.1,
    accel: 1.08,
    grip: 1.04,
    bars: { speed: 5, accel: 4, handling: 4 },
  },
  {
    id: "track-day-coupe",
    name: "Track-Day Coupe",
    tagline: "Stuck to the road. Best in the corners.",
    file: "track-day-coupe.glb",
    paint: ["Paint_Track_Orange"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.34,
    length: 4.6,
    height: 1.6,
    top: 1.02,
    accel: 1.04,
    grip: 1.12,
    bars: { speed: 4, accel: 4, handling: 5 },
  },
  {
    id: "drag-coupe",
    name: "Drag Coupe",
    tagline: "Launches like a rocket. Hates corners.",
    file: "drag-coupe.glb",
    paint: ["Paint_Drag_Red"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.36,
    length: 5.4,
    height: 1.7,
    top: 1.08,
    accel: 1.2,
    grip: 0.88,
    bars: { speed: 5, accel: 5, handling: 2 },
  },
  {
    id: "electric-sports-saloon",
    name: "Electric Saloon",
    tagline: "Instant torque, silent menace.",
    file: "electric-sports-saloon.glb",
    paint: ["Paint_Pearl"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.35,
    length: 4.6,
    height: 1.7,
    top: 0.98,
    accel: 1.14,
    grip: 1.0,
    bars: { speed: 3, accel: 5, handling: 3 },
  },
  {
    id: "executive-sedan",
    name: "Executive Sedan",
    tagline: "Oga's ride. Comfortable, heavy, steady.",
    file: "executive-sedan.glb",
    paint: ["Paint_Blue"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.35,
    length: 5,
    height: 1.8,
    top: 0.95,
    accel: 0.92,
    grip: 0.97,
    bars: { speed: 3, accel: 2, handling: 3 },
  },
  {
    id: "v12-grand-coupe",
    name: "V12 Grand Coupe",
    tagline: "Grand tourer with a V12 roar.",
    file: "v12-grand-coupe.glb",
    paint: ["Paint_Steel_Blue"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.355,
    length: 4.8,
    height: 1.35,
    top: 1.08,
    accel: 1.0,
    grip: 0.98,
    bars: { speed: 5, accel: 3, handling: 3 },
  },
  {
    id: "mid-engine-sports-coupe",
    name: "Mid-Engine Coupe",
    tagline: "Sharp, balanced, hungry for apexes.",
    file: "mid-engine-sports-coupe.glb",
    paint: ["Paint_Racing_Blue"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.33,
    length: 4.45,
    height: 1.15,
    top: 1.04,
    accel: 1.04,
    grip: 1.08,
    bars: { speed: 4, accel: 4, handling: 5 },
  },
  {
    id: "super-saloon",
    name: "Super Saloon",
    tagline: "Four doors, supercar pace.",
    file: "super-saloon.glb",
    paint: ["Paint_Super_Green"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.345,
    length: 4.8,
    height: 1.45,
    top: 1.04,
    accel: 1.08,
    grip: 1.0,
    bars: { speed: 4, accel: 4, handling: 3 },
  },
  {
    id: "targa-sports-car",
    name: "Targa Sports",
    tagline: "Roof off, wind in your face.",
    file: "targa-sports-car.glb",
    paint: ["Paint_Silver"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.335,
    length: 4.35,
    height: 1.25,
    top: 1.0,
    accel: 1.02,
    grip: 1.06,
    bars: { speed: 4, accel: 3, handling: 4 },
  },
  {
    id: "classic-v8-fastback",
    name: "Classic V8 Fastback",
    tagline: "Old-school muscle. Loud and proud.",
    file: "classic-v8-fastback.glb",
    paint: ["Paint_Classic_Blue"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.35,
    length: 4.9,
    height: 1.4,
    top: 1.0,
    accel: 1.06,
    grip: 0.92,
    bars: { speed: 4, accel: 4, handling: 2 },
  },
  {
    id: "widebody-drift-coupe",
    name: "Widebody Drift",
    tagline: "Sideways is the fast way.",
    file: "widebody-drift-coupe.glb",
    paint: ["Paint_Drift_Purple"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.335,
    length: 4.35,
    height: 1.25,
    top: 0.98,
    accel: 1.06,
    grip: 0.9,
    bars: { speed: 3, accel: 4, handling: 2 },
  },
  {
    id: "pocket-rocket-hatch",
    name: "Pocket Rocket",
    tagline: "Small hatch, big attitude.",
    file: "pocket-rocket-hatch.glb",
    paint: ["Paint_Pocket_Yellow"],
    scale: 1,
    flip: false,
    wheels: STD_WHEELS,
    wheelRadius: 0.29,
    length: 3.6,
    height: 1.6,
    top: 0.9,
    accel: 1.0,
    grip: 1.1,
    bars: { speed: 2, accel: 3, handling: 5 },
  },
  {
    id: "gt",
    name: "Overdrive GT",
    tagline: "The original. Balanced everywhere.",
    file: null,
    paint: [],
    scale: 1,
    flip: false,
    wheels: null,
    wheelRadius: 0.36,
    length: 4.7,
    height: 1.2,
    top: 1,
    accel: 1,
    grip: 1,
    bars: { speed: 4, accel: 3, handling: 4 },
  },
  {
    id: "danfo",
    name: "Danfo Bus",
    tagline: "Lagos legend. Slow, wide, unstoppable.",
    file: "minibus.glb",
    paint: ["minibus_body_pbr"],
    fixedColor: "#f7c600",
    scale: 0.82,
    flip: false,
    wheels: ["minibus_wheel_fl", "minibus_wheel_fr", "minibus_wheel_rl", "minibus_wheel_rr"],
    wheelRadius: 0.33,
    length: 5.1,
    height: 2.6,
    top: 0.74,
    accel: 0.78,
    grip: 0.82,
    bars: { speed: 1, accel: 1, handling: 1 },
  },
  {
    id: "keke",
    name: "Keke Napep",
    tagline: "Three wheels, zero fear. For the bravest.",
    file: "auto-rickshaw.glb",
    paint: [],
    scale: 1.35,
    flip: false,
    wheels: null,
    wheelRadius: 0.3,
    length: 2.6,
    height: 1.9,
    top: 0.6,
    accel: 0.9,
    grip: 0.86,
    bars: { speed: 1, accel: 2, handling: 2 },
  },
];

export const DEFAULT_CAR: CarId = "hypercar";

export const carSpec = (id?: string | null): CarSpec => CARS.find((c) => c.id === id) ?? CARS.find((c) => c.id === DEFAULT_CAR)!;

/** Where the model files are served from. */
export const CAR_MODEL_BASE = "/models/cars/";
