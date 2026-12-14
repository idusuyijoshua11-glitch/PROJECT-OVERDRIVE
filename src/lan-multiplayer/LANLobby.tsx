/**
 * LANLobby.tsx
 * The LAN room: a 3D hangout everyone on the network walks around in,
 * plus chat, driver list, ready-up, race control and invite.
 */
import type { FormEvent, MutableRefObject } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { QRCodeSVG } from "qrcode.react";
import * as THREE from "three";
import { CarModel, preloadCar } from "./lanCar";
import { CARS, carSpec } from "./lanCars";
import {
  CHAT_MAX_LENGTH,
  DEFAULT_LAPS,
  LAP_OPTIONS,
  EMOTES,
  PLAYER_COLORS,
  START_DELAYS,
  type ActiveEmote,
  type ChatMessage,
  type LanRoomApi,
  type LobbyPos,
  type Player,
  type Room,
  type TimeOfDay,
  type TrackEnvironment,
} from "./lanServer";

/* ------------------------------------------------------------------ */
/* Scene constants                                                     */
/* ------------------------------------------------------------------ */

const WALK_BOUNDS = { x: 10.6, z: 7.8 };
const PODIUM_RADIUS = 3.1;
const WALK_SPEED = 5.2;
const SEND_EVERY_MS = 66;
const BUBBLE_MS = 6000;

const fmtTime = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}.${String(Math.floor(ms % 1000)).padStart(3, "0")}`;

const emoteIcon = (id: string) => EMOTES.find((e) => e.id === id)?.icon ?? "✨";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function keepInRoom(x: number, z: number) {
  let nx = clamp(x, -WALK_BOUNDS.x, WALK_BOUNDS.x);
  let nz = clamp(z, -WALK_BOUNDS.z, WALK_BOUNDS.z);
  const d = Math.hypot(nx, nz);
  if (d < PODIUM_RADIUS) {
    const k = PODIUM_RADIUS / Math.max(d, 0.001);
    nx = d < 0.001 ? PODIUM_RADIUS : nx * k;
    nz = d < 0.001 ? 0 : nz * k;
  }
  return { x: nx, z: nz };
}

/* ------------------------------------------------------------------ */
/* 3D pieces                                                           */
/* ------------------------------------------------------------------ */

function Neon({
  position,
  size,
  color = "#ff2a2a",
  intensity = 2.4,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color?: string;
  intensity?: number;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={intensity} toneMapped={false} />
    </mesh>
  );
}

function GamingDesk({ side, z, hue }: { side: 1 | -1; z: number; hue: string }) {
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame(({ clock }) => {
    if (screen.current) {
      screen.current.emissiveIntensity = 1.1 + Math.sin(clock.elapsedTime * 1.7 + phase) * 0.25;
    }
  });

  return (
    <group position={[side * 12.3, 0, z]} rotation={[0, side === 1 ? -Math.PI / 2 : Math.PI / 2, 0]}>
      {/* desk top + legs */}
      <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.08, 1.1]} />
        <meshStandardMaterial color="#141418" metalness={0.4} roughness={0.5} />
      </mesh>
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.39, 0]}>
          <boxGeometry args={[0.07, 0.78, 0.9]} />
          <meshStandardMaterial color="#0b0b0e" />
        </mesh>
      ))}
      <Neon position={[0, 0.74, 0.56]} size={[2.4, 0.03, 0.03]} color={hue} intensity={2} />
      {/* monitor */}
      <mesh position={[0, 1.32, -0.3]}>
        <boxGeometry args={[1.5, 0.86, 0.06]} />
        <meshStandardMaterial color="#09090b" />
      </mesh>
      <mesh position={[0, 1.32, -0.265]}>
        <planeGeometry args={[1.38, 0.76]} />
        <meshStandardMaterial ref={screen} color="#050507" emissive={hue} emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.98, -0.32]}>
        <boxGeometry args={[0.08, 0.36, 0.08]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      {/* keyboard */}
      <mesh position={[0, 0.84, 0.15]}>
        <boxGeometry args={[0.8, 0.03, 0.26]} />
        <meshStandardMaterial color="#1b1b20" emissive={hue} emissiveIntensity={0.25} />
      </mesh>
      {/* PC tower */}
      <group position={[1.55, 0.45, -0.1]}>
        <mesh>
          <boxGeometry args={[0.45, 0.9, 0.85]} />
          <meshStandardMaterial color="#101014" metalness={0.5} roughness={0.35} />
        </mesh>
        <Neon position={[-0.23, 0, 0]} size={[0.01, 0.8, 0.04]} color={hue} intensity={2.5} />
      </group>
      {/* chair */}
      <group position={[0, 0, 1.05]}>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[0.6, 0.1, 0.6]} />
          <meshStandardMaterial color="#1a1a1f" />
        </mesh>
        <mesh position={[0, 0.95, 0.28]}>
          <boxGeometry args={[0.6, 0.85, 0.1]} />
          <meshStandardMaterial color="#1a1a1f" />
        </mesh>
        <Neon position={[0, 0.95, 0.34]} size={[0.08, 0.7, 0.01]} color={hue} intensity={1.6} />
      </group>
    </group>
  );
}

function BigScreen({ lines }: { lines: { code: string; title: string; sub: string; accent: string } }) {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 448;
    return c;
  }, []);
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [canvas]);

  useEffect(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#14070a");
    g.addColorStop(1, "#050505");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // scanlines
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);

    ctx.strokeStyle = lines.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    ctx.textAlign = "center";
    ctx.fillStyle = "#8b8585";
    ctx.font = "700 30px Orbitron, 'Segoe UI', Arial, sans-serif";
    ctx.fillText("PROJECT OVERDRIVE · LAN ROOM", w / 2, 78);

    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = lines.accent;
    ctx.shadowBlur = 28;
    ctx.font = "900 150px Orbitron, 'Segoe UI', Arial, sans-serif";
    ctx.fillText(lines.code, w / 2, 235);
    ctx.shadowBlur = 0;

    ctx.fillStyle = lines.accent;
    ctx.font = "800 46px Orbitron, 'Segoe UI', Arial, sans-serif";
    ctx.fillText(lines.title, w / 2, 320);

    ctx.fillStyle = "#b9b3b3";
    ctx.font = "600 30px Rajdhani, 'Segoe UI', Arial, sans-serif";
    ctx.fillText(lines.sub, w / 2, 378);

    texture.needsUpdate = true;
  }, [canvas, texture, lines.code, lines.title, lines.sub, lines.accent]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={[0, 4.1, -10.85]}>
      <mesh>
        <boxGeometry args={[11.6, 5.3, 0.2]} />
        <meshStandardMaterial color="#060606" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.11]}>
        <planeGeometry args={[11.2, 4.9]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0, 2.5]} color={lines.accent} intensity={6} distance={14} />
    </group>
  );
}

function Podium({ color, racing, carId }: { color: string; racing: boolean; carId?: string }) {
  const spin = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (spin.current) spin.current.rotation.y += delta * (racing ? 1.6 : 0.35);
  });

  return (
    <group>
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <cylinderGeometry args={[2.7, 2.9, 0.3, 48]} />
        <meshStandardMaterial color="#121216" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.45, 2.62, 64]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.4} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <group ref={spin} position={[0, 0.32, 0]}>
        <CarModel carId={carId} color={color} motion={() => ({ speed: 0, steering: 0 })} />
      </group>
      <spotLight position={[0, 7.5, 0]} angle={0.5} penumbra={0.6} intensity={60} distance={14} color="#ffffff" castShadow />
    </group>
  );
}

function Room3D({ accent }: { accent: string }) {
  const deskHues = ["#ff2a2a", "#2a8cff", "#b84dff", "#39ff9a"];
  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 22]} />
        <meshStandardMaterial color="#0b0b0e" metalness={0.55} roughness={0.42} />
      </mesh>
      <gridHelper args={[28, 28, "#3a0d0d", "#1a0b0b"]} position={[0, 0.005, 0]} />

      {/* walls */}
      <mesh position={[0, 3.5, -11]} receiveShadow>
        <boxGeometry args={[28, 7, 0.2]} />
        <meshStandardMaterial color="#0d0c0f" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 14, 3.5, 0]} receiveShadow>
          <boxGeometry args={[0.2, 7, 22]} />
          <meshStandardMaterial color="#0d0c0f" roughness={0.9} />
        </mesh>
      ))}

      {/* neon trim */}
      <Neon position={[0, 0.04, -10.85]} size={[28, 0.06, 0.06]} color={accent} />
      <Neon position={[0, 6.9, -10.85]} size={[28, 0.06, 0.06]} color={accent} intensity={1.6} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Neon position={[side * 13.85, 0.04, 0]} size={[0.06, 0.06, 22]} color={accent} />
          <Neon position={[side * 13.85, 6.9, 0]} size={[0.06, 0.06, 22]} color={accent} intensity={1.6} />
          {[-8.5, -7.6].map((x) => (
            <Neon key={x} position={[side * -x, 3.6, -10.85]} size={[0.08, 5.6, 0.08]} color={accent} intensity={1.8} />
          ))}
        </group>
      ))}

      {/* gaming desks along both side walls */}
      {[-6.5, -2.2, 2.2, 6.5].map((z, i) => (
        <group key={z}>
          <GamingDesk side={-1} z={z} hue={deskHues[i % deskHues.length]} />
          <GamingDesk side={1} z={z} hue={deskHues[(i + 2) % deskHues.length]} />
        </group>
      ))}

      {/* bean bags / sofa corner near the screen */}
      {[-5.6, 5.6].map((x) => (
        <mesh key={x} position={[x, 0.35, -8.6]} scale={[1.4, 0.7, 1.1]} castShadow>
          <sphereGeometry args={[0.7, 20, 14]} />
          <meshStandardMaterial color="#1c1420" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

type AvatarProps = {
  player: Player;
  isLocal: boolean;
  isHost: boolean;
  getTarget: () => LobbyPos | undefined;
  bubble?: string;
  typing: boolean;
  emote?: ActiveEmote;
};

function Avatar({ player, isLocal, isHost, getTarget, bubble, typing, emote }: AvatarProps) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const yaw = useRef(0);
  const phase = useRef(0);
  const placed = useRef(false);
  const color = player.color || "#ff2a2a";
  const offline = player.connected === false;

  useFrame((_, delta) => {
    const g = group.current;
    const target = getTarget();
    if (!g || !target) return;

    if (!placed.current) {
      g.position.set(target.x, 0, target.z);
      yaw.current = target.yaw;
      placed.current = true;
    }

    const before = g.position.clone();
    const alpha = isLocal ? 1 : 1 - Math.exp(-delta * 10);
    g.position.x += (target.x - g.position.x) * alpha;
    g.position.z += (target.z - g.position.z) * alpha;

    const turn = Math.atan2(Math.sin(target.yaw - yaw.current), Math.cos(target.yaw - yaw.current));
    yaw.current += turn * Math.min(1, delta * 12);
    g.rotation.y = yaw.current;

    const speed = before.distanceTo(g.position) / Math.max(delta, 0.001);
    if (body.current) {
      if (speed > 0.4) phase.current += delta * 11;
      else phase.current *= 0.85;
      body.current.position.y = Math.abs(Math.sin(phase.current)) * 0.09;
      body.current.rotation.x = -Math.min(speed / WALK_SPEED, 1) * 0.12;
    }
  });

  return (
    <group ref={group}>
      {/* ready ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.55, 0.7, 40]} />
        <meshStandardMaterial
          color={player.ready ? "#39ff9a" : color}
          emissive={player.ready ? "#39ff9a" : color}
          emissiveIntensity={player.ready ? 1 : 0.6}
          transparent
          opacity={player.ready ? 1 : 0.45}
          toneMapped={false}
        />
      </mesh>

      <group ref={body}>
        <mesh position={[0, 0.92, 0]} castShadow>
          <capsuleGeometry args={[0.36, 0.72, 6, 14]} />
          <meshStandardMaterial
            color={color}
            metalness={0.35}
            roughness={0.4}
            transparent={offline}
            opacity={offline ? 0.35 : 1}
          />
        </mesh>
        <mesh position={[0, 1.72, 0]} castShadow>
          <sphereGeometry args={[0.31, 20, 16]} />
          <meshStandardMaterial color="#17171c" metalness={0.5} roughness={0.25} transparent={offline} opacity={offline ? 0.35 : 1} />
        </mesh>
        {/* helmet visor (faces -z = forward) */}
        <mesh position={[0, 1.74, -0.24]}>
          <boxGeometry args={[0.42, 0.13, 0.1]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
      </group>

      <Html position={[0, 2.35, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
        <div className={`lr-tag ${isLocal ? "lr-tag--you" : ""} ${offline ? "lr-tag--off" : ""}`}>
          {isHost && <span className="lr-tag-crown">★</span>}
          <i style={{ background: color }} />
          {player.name}
          {isLocal ? " · YOU" : ""}
          {offline ? " · OFFLINE" : player.ready ? " ✓" : ""}
        </div>
        {(bubble || typing || emote) && (
          <div className="lr-bubble-stack">
            {emote && <div className="lr-emote" key={emote.at}>{emoteIcon(emote.emote)}</div>}
            {bubble ? (
              <div className="lr-bubble">{bubble}</div>
            ) : typing ? (
              <div className="lr-bubble lr-bubble--typing">
                <span />
                <span />
                <span />
              </div>
            ) : null}
          </div>
        )}
      </Html>
    </group>
  );
}

/** Moves the local avatar from keys / tap target and streams the position. */
function LocalController({
  posRef,
  keysRef,
  tapTargetRef,
  onMove,
}: {
  posRef: MutableRefObject<LobbyPos>;
  keysRef: MutableRefObject<Set<string>>;
  tapTargetRef: MutableRefObject<{ x: number; z: number } | null>;
  onMove: (pos: LobbyPos) => void;
}) {
  const lastSent = useRef(0);
  const dirty = useRef(false);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;
    let dx = 0;
    let dz = 0;
    if (keys.has("w") || keys.has("arrowup")) dz -= 1;
    if (keys.has("s") || keys.has("arrowdown")) dz += 1;
    if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
    if (keys.has("d") || keys.has("arrowright")) dx += 1;

    const pos = posRef.current;

    if (dx || dz) {
      tapTargetRef.current = null;
    } else if (tapTargetRef.current) {
      const tx = tapTargetRef.current.x - pos.x;
      const tz = tapTargetRef.current.z - pos.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.15) tapTargetRef.current = null;
      else {
        dx = tx / dist;
        dz = tz / dist;
        if (dist < WALK_SPEED * delta) {
          dx *= dist / (WALK_SPEED * delta);
          dz *= dist / (WALK_SPEED * delta);
        }
      }
    }

    if (dx || dz) {
      const len = Math.hypot(dx, dz);
      const step = (WALK_SPEED * delta) / Math.max(len, 1);
      const next = keepInRoom(pos.x + dx * step, pos.z + dz * step);
      posRef.current = { x: next.x, z: next.z, yaw: Math.atan2(-dx, -dz) };
      dirty.current = true;
    }

    const now = performance.now();
    if (dirty.current && now - lastSent.current > SEND_EVERY_MS) {
      lastSent.current = now;
      dirty.current = false;
      onMove(posRef.current);
    }
  });

  return null;
}

function CameraRig({
  posRef,
  mode,
}: {
  posRef: MutableRefObject<LobbyPos>;
  mode: "follow" | "overview";
}) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1, 0));
  const desired = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const p = posRef.current;
    // Portrait phones see less sideways, so pull the camera back.
    const back = size.width / Math.max(size.height, 1) < 1 ? 1.55 : 1;
    if (mode === "follow") {
      desired.current.set(p.x * 0.85, 7.2 * back, p.z + 10.5 * back);
      look.current.lerp(new THREE.Vector3(p.x, 1.1, p.z - 1.5), 1 - Math.exp(-delta * 5));
    } else {
      desired.current.set(0, 15.5 * back, 15 * back);
      look.current.lerp(new THREE.Vector3(0, 0.5, -1.5), 1 - Math.exp(-delta * 4));
    }
    camera.position.lerp(desired.current, 1 - Math.exp(-delta * 3.2));
    camera.lookAt(look.current);
  });

  return null;
}

type SceneProps = {
  room: Room;
  myId: string | null;
  hostId?: string;
  accent: string;
  screen: { code: string; title: string; sub: string; accent: string };
  timeOfDay: TimeOfDay;
  lobbyPositions: MutableRefObject<Map<string, LobbyPos>>;
  localPosRef: MutableRefObject<LobbyPos>;
  keysRef: MutableRefObject<Set<string>>;
  tapTargetRef: MutableRefObject<{ x: number; z: number } | null>;
  onMove: (pos: LobbyPos) => void;
  cameraMode: "follow" | "overview";
  bubbles: Record<string, string>;
  typing: Record<string, number>;
  emotes: Record<string, ActiveEmote>;
};

function LobbyScene(props: SceneProps) {
  const { room, myId, hostId, accent, timeOfDay } = props;
  const me = room.players.find((p) => p.id === myId);
  const ambient = timeOfDay === "day" ? 0.55 : timeOfDay === "sunset" ? 0.4 : 0.28;

  const onFloorTap = (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const target = keepInRoom(event.point.x, event.point.z);
    props.tapTargetRef.current = target;
  };

  return (
    <>
      <color attach="background" args={["#050506"]} />
      <fog attach="fog" args={["#050506", 22, 46]} />
      <ambientLight intensity={ambient} />
      <hemisphereLight args={["#ffffff", "#200505", 0.35]} />
      <directionalLight position={[6, 12, 8]} intensity={0.6} castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-10, 4, 0]} color="#ff2a2a" intensity={14} distance={16} />
      <pointLight position={[10, 4, 0]} color="#2a5bff" intensity={10} distance={16} />

      <Room3D accent={accent} />
      <BigScreen lines={props.screen} />
      <Podium color={me?.color || "#ff2a2a"} racing={room.status === "racing"} carId={me?.car} />

      {/* invisible floor that catches taps for tap-to-walk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} onPointerDown={onFloorTap} visible={false}>
        <planeGeometry args={[28, 22]} />
        <meshBasicMaterial />
      </mesh>

      {room.players.map((player) => {
        const isLocal = player.id === myId;
        return (
          <Avatar
            key={player.id}
            player={player}
            isLocal={isLocal}
            isHost={player.id === hostId}
            getTarget={() =>
              isLocal ? props.localPosRef.current : props.lobbyPositions.current.get(player.id) ?? player.pos
            }
            bubble={props.bubbles[player.id]}
            typing={Boolean(props.typing[player.id])}
            emote={props.emotes[player.id]}
          />
        );
      })}

      <LocalController
        posRef={props.localPosRef}
        keysRef={props.keysRef}
        tapTargetRef={props.tapTargetRef}
        onMove={props.onMove}
      />
      <CameraRig posRef={props.localPosRef} mode={props.cameraMode} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Side panels                                                         */
/* ------------------------------------------------------------------ */

function ChatPanel({
  chat,
  myId,
  typingNames,
  onSend,
  onTyping,
}: {
  chat: ChatMessage[];
  myId: string | null;
  typingNames: string[];
  onSend: (text: string) => boolean;
  onTyping: (typing: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const typingSent = useRef(false);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.length]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (onSend(draft)) {
      setDraft("");
      typingSent.current = false;
    }
  }

  return (
    <div className="lr-chat">
      <ol className="lr-chat-list" ref={listRef} aria-live="polite">
        {chat.length === 0 && <li className="lr-chat-empty">No messages yet. Say hi to the room 👋</li>}
        {chat.map((message) =>
          message.system ? (
            <li key={message.id} className="lr-chat-sys">
              <span>{message.text}</span>
            </li>
          ) : (
            <li key={message.id} className={`lr-chat-msg ${message.playerId === myId ? "lr-chat-msg--me" : ""}`}>
              <strong style={{ color: message.color || "#ff4d3d" }}>{message.playerName}</strong>
              <time>
                {new Date(message.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </time>
              <p>{message.text}</p>
            </li>
          )
        )}
      </ol>

      <div className="lr-typing" aria-live="polite">
        {typingNames.length > 0 &&
          `${typingNames.slice(0, 2).join(", ")}${typingNames.length > 2 ? ` +${typingNames.length - 2}` : ""} ${
            typingNames.length === 1 ? "is" : "are"
          } typing…`}
      </div>

      <form className="lr-chat-form" onSubmit={submit}>
        <input
          className="pw-input lr-chat-input"
          value={draft}
          maxLength={CHAT_MAX_LENGTH}
          placeholder="Message the room…"
          onChange={(event) => {
            setDraft(event.target.value);
            const typing = event.target.value.trim().length > 0;
            if (typing !== typingSent.current) {
              typingSent.current = typing;
              onTyping(typing);
            } else if (typing) {
              onTyping(true); // server throttles repeats
            }
          }}
          onBlur={() => {
            if (typingSent.current) {
              typingSent.current = false;
              onTyping(false);
            }
          }}
          autoComplete="off"
        />
        <button className="pw-btn pw-btn--launch pw-btn--sm lr-send" type="submit" disabled={!draft.trim()}>
          <span>SEND</span>
        </button>
      </form>
    </div>
  );
}

function DriversPanel({ api }: { api: LanRoomApi }) {
  const { room, myId, hostId, isHost, me, actions } = api;
  if (!room) return null;
  const takenColors = new Set(room.players.filter((p) => p.id !== myId).map((p) => p.color));

  return (
    <div className="lr-drivers">
      <ul className="lr-driver-list">
        {room.players.map((player, index) => (
          <li key={player.id} className={`lr-driver ${player.id === myId ? "lr-driver--me" : ""}`}>
            <span className="lr-driver-pos">P{index + 1}</span>
            <i className="lr-dot" style={{ background: player.color }} />
            <span className="lr-driver-name">
              {player.name}
              <span className="lr-driver-pills">
                {player.id === hostId && <em className="pw-pill">HOST</em>}
                {player.id === myId && <em className="pw-pill pw-pill--you">YOU</em>}
              </span>
            </span>
            <span
              className={
                player.connected === false ? "pw-amber" : player.ready ? "pw-green" : "pw-dim"
              }
            >
              {player.connected === false ? "OFFLINE" : player.ready ? "READY" : "NOT READY"}
              <small className="lr-driver-car">{carSpec(player.car).name}</small>
            </span>
            {isHost && player.id !== myId && (
              <span className="lr-driver-actions">
                <button type="button" title={`Make ${player.name} host`} onClick={() => actions.makeHost(player.id)}>
                  ★
                </button>
                <button
                  type="button"
                  title={`Remove ${player.name}`}
                  onClick={() => {
                    if (window.confirm(`Remove ${player.name} from the room?`)) actions.kickPlayer(player.id);
                  }}
                >
                  ✕
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="lr-colors">
        <span className="pw-label">YOUR COLOR</span>
        <div className="lr-swatches">
          {PLAYER_COLORS.map((color) => {
            const taken = takenColors.has(color) && room.players.length <= PLAYER_COLORS.length;
            return (
              <button
                key={color}
                type="button"
                className={`lr-swatch ${me?.color === color ? "is-on" : ""}`}
                style={{ background: color }}
                disabled={taken}
                title={taken ? "Taken" : color}
                aria-label={`Color ${color}${taken ? " (taken)" : ""}`}
                onClick={() => actions.setColor(color)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GaragePanel({ api }: { api: LanRoomApi }) {
  const { me, room, actions } = api;
  const locked = room?.status !== "waiting";
  // start downloading every car so switching is instant
  useEffect(() => CARS.forEach((c) => c.file && preloadCar(c.id)), []);
  const current = carSpec(me?.car);
  const Bars = ({ label, value }: { label: string; value: number }) => (
    <div className="lr-car-bar">
      <span>{label}</span>
      <div>
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i <= value ? "is-on" : ""} />
        ))}
      </div>
    </div>
  );
  return (
    <div className="lr-garage">
      <p className="pw-hint">
        Your car spins on the podium. Everyone in the race sees the car you pick{locked ? ". Locked until this race ends" : ""}.
      </p>
      <ul className="lr-cars">
        {CARS.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`lr-car ${current.id === c.id ? "is-on" : ""}`}
              disabled={locked}
              onClick={() => {
                preloadCar(c.id);
                actions.setCar(c.id);
              }}
              onMouseEnter={() => preloadCar(c.id)}
            >
              <span className="lr-car-name">
                {c.name}
                {current.id === c.id && <em>SELECTED</em>}
              </span>
              <small>{c.tagline}</small>
              <Bars label="SPEED" value={c.bars.speed} />
              <Bars label="ACCEL" value={c.bars.accel} />
              <Bars label="HANDLING" value={c.bars.handling} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RacePanel({
  api,
  countdownSeconds,
}: {
  api: LanRoomApi;
  countdownSeconds: number;
}) {
  const { room, isHost, actions, startAt } = api;
  const [delay, setDelay] = useState<number>(0);
  if (!room) return null;

  const online = room.players.filter((p) => p.connected !== false);
  const readyCount = online.filter((p) => p.ready).length;
  const allReady = online.length > 0 && readyCount === online.length;
  const locked = room.status !== "waiting" || !isHost;

  return (
    <div className="lr-race">
      <div className="pw-settings">
        <label className="pw-setting">
          <span>TIME OF DAY</span>
          <select
            className="pw-select"
            value={room.settings.timeOfDay}
            disabled={locked}
            onChange={(event) => actions.updateSettings({ timeOfDay: event.target.value as TimeOfDay })}
          >
            <option value="day">DAY</option>
            <option value="sunset">SUNSET</option>
            <option value="night">NIGHT</option>
          </select>
        </label>
        <label className="pw-setting">
          <span>RACE ENVIRONMENT</span>
          <select
            className="pw-select"
            value={room.settings.trackEnvironment}
            disabled={locked}
            onChange={(event) =>
              actions.updateSettings({ trackEnvironment: event.target.value as TrackEnvironment })
            }
          >
            <option value="f1-track">F1 TRACK</option>
            <option value="normal-road">NORMAL ROAD</option>
          </select>
        </label>
        <label className="pw-setting">
          <span>RACE LENGTH</span>
          <select
            className="pw-select"
            value={room.settings.laps ?? DEFAULT_LAPS}
            disabled={locked}
            onChange={(event) => actions.updateSettings({ laps: Number(event.target.value) })}
          >
            {LAP_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} LAPS
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={`lr-readybar ${allReady ? "is-all" : ""}`}>
        <span>READY CHECK</span>
        <strong>
          {readyCount}/{online.length}
        </strong>
        <div className="lr-readybar-track">
          <i style={{ width: `${online.length ? (readyCount / online.length) * 100 : 0}%` }} />
        </div>
      </div>

      {room.status === "countdown" && startAt !== null ? (
        <div className="pw-countdown-panel">
          <span className="pw-countdown-label">RACE STARTS IN</span>
          <strong className="pw-countdown-number">{countdownSeconds}</strong>
          <span className="pw-countdown-unit">SECONDS</span>
          {isHost ? (
            <button className="pw-btn pw-btn--abort" type="button" onClick={actions.cancelMatch}>
              CANCEL COUNTDOWN
            </button>
          ) : (
            <p className="pw-hint">The host controls the countdown.</p>
          )}
        </div>
      ) : room.status === "racing" ? (
        <div className="pw-race-status">
          <strong>RACE IN PROGRESS</strong>
          <p>Jump back into the race view, or wait here in the room.</p>
          <button className="pw-btn pw-btn--launch" type="button" onClick={() => api.setRaceViewOpen(true)}>
            <span>OPEN RACE VIEW</span>
            <b aria-hidden="true">▶▶</b>
          </button>
          {isHost && (
            <button className="pw-btn pw-btn--abort" type="button" onClick={actions.endRace}>
              END RACE FOR EVERYONE
            </button>
          )}
        </div>
      ) : isHost ? (
        <>
          <p className="pw-hint lr-auto-hint">
            🏁 The race starts on its own when everyone presses READY. Or start it yourself:
          </p>
          <label className="pw-setting pw-delay-setting">
            <span>START</span>
            <select className="pw-select" value={delay} onChange={(event) => setDelay(Number(event.target.value))}>
              {START_DELAYS.map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "NOW (5s LIGHTS)" : value < 60 ? `IN ${value} SECONDS` : `IN ${value / 60} MINUTE${value > 60 ? "S" : ""}`}
                </option>
              ))}
            </select>
          </label>
          {!allReady && online.length > 1 && (
            <p className="pw-hint">Not everyone is ready. You can still start manually.</p>
          )}
          <button
            className="pw-btn pw-btn--launch"
            type="button"
            onClick={() => actions.startMatch(delay)}
            disabled={api.status !== "CONNECTED"}
          >
            <span>START RACE</span>
            <b aria-hidden="true">▶▶</b>
          </button>
        </>
      ) : (
        <div className="pw-race-status">
          <strong>{allReady ? "EVERYONE READY" : "READY UP TO RACE"}</strong>
          <p>The race starts automatically as soon as every driver presses READY (or when the host starts it).</p>
        </div>
      )}
    </div>
  );
}

function InvitePanel({ api }: { api: LanRoomApi }) {
  const { room, joinUrl, notify } = api;
  if (!room) return null;

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied.`, "success");
    } catch {
      notify(`Copy unavailable. Share the ${label.toLowerCase()} manually.`, "error");
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Project Overdrive LAN room",
          text: `Join my LAN room! Code: ${room!.roomCode}`,
          url: joinUrl,
        });
        return;
      } catch {
        /* fall back to copy */
      }
    }
    copy(joinUrl, "Invite link");
  }

  return (
    <div className="pw-invite lr-invite">
      <span className="pw-label">ROOM CODE · TAP TO COPY</span>
      <button className="pw-roomcode" type="button" onClick={() => copy(room.roomCode, "Room code")}>
        {room.roomCode.split("").map((ch, i) => (
          <span key={i}>{ch}</span>
        ))}
      </button>
      {joinUrl && (
        <>
          <div className="pw-qr">
            <span className="pw-qr-corner pw-qr-corner--tl" />
            <span className="pw-qr-corner pw-qr-corner--tr" />
            <span className="pw-qr-corner pw-qr-corner--bl" />
            <span className="pw-qr-corner pw-qr-corner--br" />
            <QRCodeSVG value={joinUrl} size={168} bgColor="#ffffff" fgColor="#0a0a0a" level="M" marginSize={2} />
          </div>
          <p className="pw-hint pw-center">Scan on a phone on the same Wi-Fi</p>
          <p className="pw-link">{joinUrl}</p>
          <div className="pw-actions">
            <button className="pw-btn pw-btn--launch pw-btn--sm" type="button" onClick={share}>
              <span>SHARE</span>
            </button>
            <button className="pw-btn pw-btn--ghost pw-btn--sm" type="button" onClick={() => copy(joinUrl, "Invite link")}>
              COPY LINK
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The lobby screen                                                    */
/* ------------------------------------------------------------------ */

type Tab = "chat" | "drivers" | "garage" | "race" | "invite";

export default function LANLobby({ api }: { api: LanRoomApi }) {
  const { room, myId, hostId, me, chat, typing, emotes, startAt, actions, lobbyPositions } = api;

  const [tab, setTab] = useState<Tab>("chat");
  const [seenChat, setSeenChat] = useState(chat.length);
  const [cameraMode, setCameraMode] = useState<"follow" | "overview">("follow");
  const [now, setNow] = useState(Date.now());

  const keysRef = useRef(new Set<string>());
  const tapTargetRef = useRef<{ x: number; z: number } | null>(null);
  const localPosRef = useRef<LobbyPos>(me?.pos ?? { x: 0, z: 5, yaw: 0 });
  const placedRef = useRef(Boolean(me?.pos));

  // First snapshot with our spawn point.
  useEffect(() => {
    if (!placedRef.current && me?.pos) {
      localPosRef.current = me.pos;
      placedRef.current = true;
    }
  }, [me?.pos]);

  // Clock for countdown + bubble expiry.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tab === "chat") setSeenChat(chat.length);
  }, [tab, chat.length]);

  // WASD / arrows, but never while typing in chat.
  useEffect(() => {
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

    const down = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
        keysRef.current.add(key);
      } else if (key === "r" && (room?.status === "waiting" || (room?.status === "countdown" && room.autoStart))) {
        actions.setReady(!me?.ready);
      } else if (key === "enter") {
        setTab("chat");
        window.setTimeout(() => document.querySelector<HTMLInputElement>(".lr-chat-input")?.focus(), 0);
      } else if (/^[1-6]$/.test(key)) {
        actions.sendEmote(EMOTES[Number(key) - 1].id);
      }
    };
    const up = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
    const clear = () => keysRef.current.clear();

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [actions, me?.ready, room?.status]);

  const bubbles = useMemo(() => {
    const out: Record<string, string> = {};
    for (const message of chat) {
      if (message.playerId && !message.system && now - message.sentAt < BUBBLE_MS) {
        out[message.playerId] = message.text.length > 90 ? `${message.text.slice(0, 88)}…` : message.text;
      }
    }
    return out;
  }, [chat, now]);

  if (!room) return null;

  const countdownSeconds = startAt === null ? 0 : Math.max(0, Math.ceil((startAt - now) / 1000));
  const online = room.players.filter((p) => p.connected !== false);
  const readyCount = online.filter((p) => p.ready).length;
  const accent =
    room.settings.timeOfDay === "sunset" ? "#ff7a1a" : room.settings.timeOfDay === "day" ? "#ff4d3d" : "#ff2a2a";

  const screen = {
    code: room.roomCode,
    accent: room.status === "countdown" ? "#ffb02e" : room.status === "racing" ? "#39ff9a" : accent,
    title:
      room.status === "countdown"
        ? `RACE STARTS IN ${countdownSeconds}`
        : room.status === "racing"
          ? "RACE IN PROGRESS"
          : `${readyCount}/${online.length} READY`,
    sub: `${room.settings.trackEnvironment === "f1-track" ? "F1 TRACK" : "NORMAL ROAD"} · ${
      room.settings.laps ?? DEFAULT_LAPS
    } LAPS · ${room.settings.timeOfDay.toUpperCase()} · ${room.players.length}/${room.maxPlayers} IN ROOM`,
  };

  const typingNames = Object.keys(typing)
    .filter((id) => id !== myId)
    .map((id) => room.players.find((p) => p.id === id)?.name)
    .filter((name): name is string => Boolean(name));

  const unread = tab === "chat" ? 0 : Math.max(0, chat.length - seenChat);
  const lightsOn = room.status === "countdown" && countdownSeconds <= 5 ? 5 - countdownSeconds + 1 : 0;

  return (
    <section className="lr" aria-label="LAN room">
      <div className="lr-stage">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [0, 9, 16], fov: 50 }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <LobbyScene
            room={room}
            myId={myId}
            hostId={hostId}
            accent={accent}
            screen={screen}
            timeOfDay={room.settings.timeOfDay}
            lobbyPositions={lobbyPositions}
            localPosRef={localPosRef}
            keysRef={keysRef}
            tapTargetRef={tapTargetRef}
            onMove={actions.moveAvatar}
            cameraMode={cameraMode}
            bubbles={bubbles}
            typing={typing}
            emotes={emotes}
          />
        </Canvas>

        <div className="lr-hud lr-hud--top">
          <div className="lr-hud-box">
            <span>LAN ROOM</span>
            <strong className="pw-mono">{room.roomCode}</strong>
          </div>
          <div className="lr-hud-box lr-hud-box--right">
            <span>IN ROOM</span>
            <strong>
              {room.players.length}/{room.maxPlayers}
            </strong>
          </div>
        </div>

        <button
          type="button"
          className="lr-cam"
          onClick={() => setCameraMode((m) => (m === "follow" ? "overview" : "follow"))}
        >
          {cameraMode === "follow" ? "◱ OVERVIEW" : "◎ FOLLOW ME"}
        </button>

        {room.status === "countdown" && startAt !== null && (
          <div className="lr-countdown" role="status">
            <div className="lr-countdown-lights">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={i < lightsOn ? "is-on" : ""} />
              ))}
            </div>
            <strong>{countdownSeconds > 60 ? `${Math.ceil(countdownSeconds / 60)} MIN` : countdownSeconds}</strong>
            <span>{room.autoStart ? "EVERYONE READY · TO THE GRID" : "RACE STARTS"}</span>
          </div>
        )}

        <div className="lr-hud lr-hud--bottom">
          <div className="lr-emotes" role="group" aria-label="Emotes">
            {EMOTES.map((emote, i) => (
              <button key={emote.id} type="button" title={`${emote.label} (${i + 1})`} onClick={() => actions.sendEmote(emote.id)}>
                {emote.icon}
              </button>
            ))}
          </div>

          {(room.status === "waiting" || (room.status === "countdown" && room.autoStart && me?.ready)) && (
            <button
              type="button"
              className={`lr-ready ${me?.ready ? "is-ready" : ""}`}
              onClick={() => actions.setReady(!me?.ready)}
              title={room.status === "countdown" ? "Not ready? Tap to stop the countdown" : "Race starts when everyone is ready"}
            >
              {room.status === "countdown" ? "✕ NOT READY" : me?.ready ? `✓ READY ${readyCount}/${online.length}` : "READY UP"}
              <small>R</small>
            </button>
          )}
        </div>

        {api.lastResults && room.status === "waiting" && (
          <div className="lr-results" role="dialog" aria-label="Race results">
            <span className="lrr-results-kicker">LAST RACE</span>
            <h3>
              {(() => {
                const mine = api.lastResults.find((r) => r.playerId === myId);
                return mine ? `YOU FINISHED P${mine.place}` : "RESULTS";
              })()}
            </h3>
            <ol>
              {api.lastResults.map((r) => (
                <li key={r.playerId} className={r.playerId === myId ? "is-me" : ""}>
                  <b>P{r.place}</b>
                  <i style={{ background: r.color }} />
                  <span>{r.name}</span>
                  <em>
                    {r.timeMs != null ? fmtTime(r.timeMs) : "DNF"}
                    <small>
                      {` · ${r.pits ?? 0} PIT${r.pits === 1 ? "" : "S"}`}
                      {r.penaltyMs ? ` · +${Math.round(r.penaltyMs / 1000)}s PEN` : ""}
                    </small>
                  </em>
                </li>
              ))}
            </ol>
            <button className="pw-btn pw-btn--launch pw-btn--sm" type="button" onClick={api.clearLastResults}>
              <span>BACK TO THE ROOM</span>
            </button>
          </div>
        )}

        <p className="lr-help">WASD / ARROWS or TAP THE FLOOR to walk · 1–6 emotes · ENTER chat</p>
      </div>

      <aside className="lr-side">
        <nav className="lr-tabs" role="tablist">
          {(
            [
              ["chat", "CHAT"],
              ["drivers", `DRIVERS ${room.players.length}`],
              ["garage", "GARAGE"],
              ["race", room.status === "countdown" ? "RACE ●" : "RACE"],
              ["invite", "INVITE"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? "is-on" : ""}
              onClick={() => setTab(id)}
            >
              {label}
              {id === "chat" && unread > 0 && <em className="lr-unread">{unread}</em>}
            </button>
          ))}
        </nav>

        <div className="lr-panel">
          {tab === "chat" && (
            <ChatPanel
              chat={chat}
              myId={myId}
              typingNames={typingNames}
              onSend={actions.sendChat}
              onTyping={actions.setTyping}
            />
          )}
          {tab === "drivers" && <DriversPanel api={api} />}
          {tab === "garage" && <GaragePanel api={api} />}
          {tab === "race" && <RacePanel api={api} countdownSeconds={countdownSeconds} />}
          {tab === "invite" && <InvitePanel api={api} />}
        </div>
      </aside>
    </section>
  );
}
