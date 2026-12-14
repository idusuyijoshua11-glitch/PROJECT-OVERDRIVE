
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

export type LANRaceData = {
  roomCode: string;
  world: string;
  timeOfDay: "day" | "night" | "sunset";
  trackEnvironment: "f1-track" | "normal-road";
  startedAt: number;
  players: { id: string; name: string }[];
};

type Props = {
  race: LANRaceData;
  onExit: () => void;
};

function Track({ road }: { road: boolean }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#101719" />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[road ? 13 : 20, 160]} />
        <meshStandardMaterial color="#24272b" roughness={0.95} />
      </mesh>

      {Array.from({ length: 25 }, (_, i) => (
        <mesh
          key={i}
          position={[0, 0.015, -75 + i * 6]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.18, 2.5]} />
          <meshBasicMaterial color="#f3f3f3" />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} position={[side * (road ? 6.7 : 10.2), 0.08, 0]}>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.3, 0.16, 160]} />
            <meshStandardMaterial color="#df2424" />
          </mesh>
          <mesh position={[side * 2.5, 0.1, 0]}>
            <boxGeometry args={[4, 0.2, 160]} />
            <meshStandardMaterial color="#32383a" />
          </mesh>
        </group>
      ))}

      {Array.from({ length: 12 }, (_, i) => (
        <group key={i} position={[0, 0.02, -55 + i * 10]}>
          <mesh position={[-2.5, 0, 0]}>
            <boxGeometry args={[0.9, 0.03, 0.9]} />
            <meshBasicMaterial color="#f0f0f0" />
          </mesh>
          <mesh position={[2.5, 0, 0]}>
            <boxGeometry args={[0.9, 0.03, 0.9]} />
            <meshBasicMaterial color="#f0f0f0" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function RaceCar({
  index,
  color,
}: {
  index: number;
  color: string;
}) {
  const group = useRef<THREE.Group>(null);
  const lane = (index % 4) - 1.5;
  const row = Math.floor(index / 4);

  useFrame((state) => {
    if (!group.current) return;
    group.current.position.z = row * 7 + Math.sin(state.clock.elapsedTime * 0.8 + index) * 0.025;
  });

  return (
    <group
      ref={group}
      position={[lane * 2.5, 0.65, 7 + row * 7]}
      rotation={[0, Math.PI, 0]}
    >
      <mesh castShadow position={[0, 0, 0]}>
        <boxGeometry args={[1.7, 0.65, 3.6]} />
        <meshStandardMaterial color={color} metalness={0.65} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.48, -0.2]}>
        <boxGeometry args={[1.25, 0.48, 1.5]} />
        <meshStandardMaterial color="#10151a" metalness={0.3} roughness={0.2} />
      </mesh>
      {[-1, 1].map((side) =>
        [-1, 1].map((front) => (
          <mesh
            key={`${side}-${front}`}
            position={[side * 0.9, -0.18, front * 1.1]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.35, 0.35, 0.2, 16]} />
            <meshStandardMaterial color="#080808" roughness={0.9} />
          </mesh>
        ))
      )}
      <mesh position={[0, 0.08, -1.84]}>
        <boxGeometry args={[1.25, 0.12, 0.08]} />
        <meshBasicMaterial color="#ff2525" />
      </mesh>
    </group>
  );
}

function GridCars({ count }: { count: number }) {
  const colors = useMemo(
    () => ["#d71920", "#e6e6e6", "#1675c7", "#e2a52b", "#252525", "#21a17b", "#8436b8", "#c5c5c5"],
    []
  );

  return (
    <group>
      {Array.from({ length: count }, (_, i) => (
        <RaceCar key={i} index={i} color={colors[i % colors.length]} />
      ))}
    </group>
  );
}

function Lighting({ timeOfDay }: { timeOfDay: LANRaceData["timeOfDay"] }) {
  const background =
    timeOfDay === "night"
      ? "#050914"
      : timeOfDay === "sunset"
        ? "#45202a"
        : "#91a9b4";

  return (
    <>
      <color attach="background" args={[background]} />
      <ambientLight intensity={timeOfDay === "night" ? 0.35 : 1.1} />
      <directionalLight
        position={[12, 22, 8]}
        intensity={timeOfDay === "night" ? 0.6 : 2}
        castShadow
      />
      {timeOfDay === "night" && (
        <pointLight position={[0, 8, -15]} color="#ff2525" intensity={18} distance={55} />
      )}
    </>
  );
}

export default function LANRaceGround({ race, onExit }: Props) {
  const road = race.trackEnvironment === "normal-road";

  return (
    <main className="fixed inset-0 z-[2000] overflow-hidden bg-[#050608] text-white">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 13, 21], fov: 48 }}
        gl={{ antialias: false, powerPreference: "low-power" }}
      >
        <Lighting timeOfDay={race.timeOfDay} />
        <Track road={road} />
        <GridCars count={Math.max(1, race.players.length)} />
        <fog attach="fog" args={[race.timeOfDay === "night" ? "#050914" : "#71838a", 35, 115]} />
      </Canvas>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/90 to-transparent p-5 sm:p-8">
        <div>
          <div className="text-[10px] font-black tracking-[0.35em] text-red-500">
            PROJECT OVERDRIVE · LAN GRID
          </div>
          <h1 className="mt-2 text-2xl font-black italic tracking-wider sm:text-4xl">
            {race.world.toUpperCase()} CIRCUIT
          </h1>
          <p className="mt-1 text-[10px] font-bold tracking-[0.2em] text-white/50">
            {race.trackEnvironment === "f1-track" ? "F1 TRACK" : "NORMAL ROAD"} · {race.timeOfDay.toUpperCase()}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">
            ROOM
          </div>
          <div className="mt-1 font-mono text-xl font-black text-red-400">
            {race.roomCode}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="text-[10px] font-black tracking-[0.3em] text-red-500">
              STARTING GRID
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {race.players.map((player, index) => (
                <div
                  key={player.id}
                  className="border border-white/15 bg-black/70 px-3 py-2"
                >
                  <span className="mr-2 text-[10px] font-black text-red-500">
                    P{index + 1}
                  </span>
                  <span className="text-xs font-bold tracking-wider">
                    {player.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-black italic tracking-widest text-white sm:text-5xl">
              GRID READY
            </div>
            <div className="mt-1 text-[9px] font-bold tracking-[0.25em] text-white/40">
              WAITING FOR RACE CONTROLS
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onExit}
        className="absolute right-5 top-24 z-10 border border-red-500/60 bg-black/80 px-4 py-3 text-[10px] font-black tracking-[0.2em] text-red-400 transition hover:bg-red-600 hover:text-white"
      >
        EXIT RACE VIEW
      </button>
    </main>
  );
}
