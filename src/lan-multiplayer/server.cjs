const http = require("http");
const os = require("os");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.OVERDRIVE_LAN_PORT) || 3002;

// Bump when the protocol changes; the game warns if an older server is running.
const SERVER_VERSION = 5;

const FRONTEND_PORT =
  process.env.OVERDRIVE_DEV === "0" ? PORT : 5173;

const DIST_DIR = path.resolve(__dirname, "../../dist");

const MAX_ROOM_SIZE = 32;
const PLAYER_CAPACITIES = [2, 4, 6, 8, 10, 12, 16, 20, 24, 32];
const MAX_CHAT_LENGTH = 300;
const CHAT_HISTORY_LIMIT = 50;

const WORLDS = ["lagos", "downtown"];
const TIMES_OF_DAY = ["day", "night", "sunset"];
const TRACK_ENVIRONMENTS = ["f1-track", "normal-road"];
const START_DELAYS = [0, 10, 60, 180, 300];

// ---- LAN room (lobby) ----
const PLAYER_COLORS = [
  "#ff2a2a", "#2a8cff", "#39ff9a", "#ffb02e", "#b84dff",
  "#ff4fd1", "#00e5ff", "#f3f3f3", "#ff7a1a", "#c6ff2e"
];
const EMOTES = ["wave", "fire", "laugh", "flag", "cool", "gg"];
// Garage (must match lanCars.ts)
const CAR_IDS = [
  "hypercar", "track-day-coupe", "drag-coupe", "electric-sports-saloon", "executive-sedan",
  "v12-grand-coupe", "mid-engine-sports-coupe", "super-saloon", "targa-sports-car",
  "classic-v8-fastback", "widebody-drift-coupe", "pocket-rocket-hatch", "gt", "danfo", "keke"
];
const DEFAULT_CAR = "hypercar";
const LOBBY_BOUNDS = { x: 13, z: 8.5 };
// How long a disconnected player keeps their seat (refresh, phone sleep, Wi-Fi blip).
const RESUME_GRACE_MS = 20000;
const HEARTBEAT_MS = 15000;

// ---- Race rules ----
const LAP_OPTIONS = [3, 5, 6, 8, 10];
const DEFAULT_LAPS = 5;
// A sector stays yellow this long after the last incident in it.
const YELLOW_MS = 8000;
const MAX_PENALTY_MS = 120000;
// Cars sit on the grid this long after the race screen opens, then the lights go out.
const GRID_HOLD_MS = 4500;
// Countdown in the LAN room once everyone has pressed READY.
const AUTO_START_MS = 3000;
// After the first driver finishes, everyone else has this long.
const FINISH_GRACE_MS = 45000;
// Once everyone has finished, results stay up this long before returning to the room.
const RESULTS_HOLD_MS = 9000;

const rooms = new Map();

function getLocalIP() {
  const interfaces = os.networkInterfaces();

  for (const entries of Object.values(interfaces)) {
    for (const entry of entries || []) {
      if (
        entry.family === "IPv4" &&
        !entry.internal &&
        (
          entry.address.startsWith("192.168.") ||
          entry.address.startsWith("10.") ||
          entry.address.startsWith("172.")
        )
      ) {
        return entry.address;
      }
    }
  }

  return "127.0.0.1";
}

function createRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code;

  do {
    code = "";

    for (let i = 0; i < 6; i++) {
      code += characters[crypto.randomInt(characters.length)];
    }
  } while (rooms.has(code));

  return code;
}

function cleanName(value) {
  if (typeof value !== "string") return "Driver";

  return (
    value
      .trim()
      .replace(/[<>]/g, "")
      .slice(0, 18) || "Driver"
  );
}

function cleanChat(value) {
  if (typeof value !== "string") return "";

  return value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function send(socket, payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function sendError(socket, message, code) {
  send(socket, {
    type: "error",
    message,
    ...(code ? { code } : {})
  });
}

function spawnPosition(index) {
  const angle = (index / 10) * Math.PI * 2 + Math.PI / 2;
  const radius = 5 + Math.floor(index / 10) * 1.6;

  return {
    x: clamp(Math.cos(angle) * radius, -LOBBY_BOUNDS.x, LOBBY_BOUNDS.x),
    z: clamp(Math.sin(angle) * radius * 0.75, -LOBBY_BOUNDS.z, LOBBY_BOUNDS.z),
    // face the middle of the room (avatars look down -z at yaw 0)
    yaw: Math.atan2(Math.cos(angle), Math.sin(angle))
  };
}

function pickColor(room) {
  const used = new Set([...room.players.values()].map((p) => p.color));
  return (
    PLAYER_COLORS.find((color) => !used.has(color)) ||
    PLAYER_COLORS[room.players.size % PLAYER_COLORS.length]
  );
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    connected: player.connected,
    ready: player.ready,
    color: player.color,
    car: player.car,
    pos: player.pos
  };
}

function getRoomSnapshot(room) {
  return {
    roomCode: room.code,
    hostId: room.hostId,
    players: [...room.players.values()].map(publicPlayer),
    maxPlayers: room.maxPlayers,
    settings: { ...room.settings },
    status: room.status,
    startAt: room.startAt,
    autoStart: room.autoStart
  };
}

function getSessionSnapshot(room) {
  const host = room.players.get(room.hostId);

  return {
    roomCode: room.code,
    hostName: host?.name || "Unknown Host",
    playerCount: room.players.size,
    maxPlayers: room.maxPlayers,
    world: room.settings.world,
    timeOfDay: room.settings.timeOfDay,
    trackEnvironment: room.settings.trackEnvironment,
    laps: room.settings.laps,
    status: room.status,
    acceptingPlayers:
      room.status === "waiting" && room.players.size < room.maxPlayers
  };
}

function listSessions() {
  return [...rooms.values()]
    .filter((room) => room.status === "waiting")
    .map(getSessionSnapshot);
}

function broadcast(room, payload, exceptId = null) {
  for (const player of room.players.values()) {
    if (player.id !== exceptId) send(player.socket, payload);
  }
}

function broadcastRoom(room) {
  broadcast(room, {
    type: "room-update",
    room: getRoomSnapshot(room)
  });

  broadcastSessions();
}

function broadcastSessions() {
  const message = {
    type: "session-list",
    sessions: listSessions()
  };

  for (const client of wss.clients) {
    send(client, message);
  }
}

function pushChat(room, chatMessage) {
  room.chat.push(chatMessage);

  if (room.chat.length > CHAT_HISTORY_LIMIT) {
    room.chat.shift();
  }

  broadcast(room, {
    type: "chat-message",
    message: chatMessage
  });
}

function systemChat(room, text) {
  pushChat(room, {
    id: crypto.randomUUID(),
    playerId: null,
    playerName: "RACE CONTROL",
    system: true,
    text,
    sentAt: Date.now()
  });
}

function createRoom(settings = {}) {
  const code = createRoomCode();

  const room = {
    code,
    hostId: null,
    players: new Map(),
    maxPlayers: PLAYER_CAPACITIES.includes(settings.maxPlayers)
      ? settings.maxPlayers
      : 8,
    createdAt: Date.now(),

    settings: {
      world: "lagos",
      timeOfDay: settings.timeOfDay || "day",
      trackEnvironment: settings.trackEnvironment || "f1-track",
      laps: LAP_OPTIONS.includes(settings.laps) ? settings.laps : DEFAULT_LAPS
    },

    status: "waiting",
    startAt: null,
    startTimer: null,
    raceStartedAt: null,
    autoStart: false,
    finishTimer: null,
    // F1 flags during a race
    flags: { red: false, yellow: {} },
    yellowTimers: {},
    chat: [],
    // A room nobody ever joins is removed after a minute.
    emptyTimer: null
  };

  rooms.set(code, room);
  scheduleEmptyRoomCleanup(room);

  return room;
}

function scheduleEmptyRoomCleanup(room) {
  clearTimeout(room.emptyTimer);
  room.emptyTimer = setTimeout(() => {
    if (rooms.get(room.code) === room && room.players.size === 0) {
      deleteRoom(room);
    }
  }, 60000);
}

function deleteRoom(room) {
  clearTimeout(room.startTimer);
  clearTimeout(room.finishTimer);
  clearFlags(room);
  clearTimeout(room.emptyTimer);

  for (const player of room.players.values()) {
    clearTimeout(player.graceTimer);
  }

  rooms.delete(room.code);
  broadcastSessions();
}

/* ---------------- F1 flags ---------------- */

function flagSnapshot(room) {
  return {
    red: room.flags.red,
    yellow: Object.keys(room.flags.yellow).map(Number).sort()
  };
}

function broadcastFlags(room, event) {
  broadcast(room, { type: "flags", flags: flagSnapshot(room), event: event || null });
}

function clearFlags(room) {
  for (const timer of Object.values(room.yellowTimers || {})) clearTimeout(timer);
  room.yellowTimers = {};
  room.flags = { red: false, yellow: {} };
}

/** Crash or stopped car in a sector: wave yellow there until it's been clear for YELLOW_MS. */
function raiseYellow(room, sector, byName) {
  const fresh = !room.flags.yellow[sector];
  room.flags.yellow[sector] = Date.now();
  clearTimeout(room.yellowTimers[sector]);
  room.yellowTimers[sector] = setTimeout(() => {
    delete room.flags.yellow[sector];
    delete room.yellowTimers[sector];
    if (room.status === "racing") {
      broadcastFlags(room, { kind: "green", sector, text: `Sector ${sector + 1} clear` });
    }
  }, YELLOW_MS);
  if (fresh) {
    broadcastFlags(room, { kind: "yellow", sector, text: `Incident in sector ${sector + 1}${byName ? ` (${byName})` : ""}` });
  }
}

function getRaceInfo(room) {
  const startedAt = room.raceStartedAt || Date.now();
  return {
    roomCode: room.code,
    laps: room.settings.laps,
    goAt: startedAt + GRID_HOLD_MS,
    serverNow: Date.now(),
    world: room.settings.world,
    timeOfDay: room.settings.timeOfDay,
    trackEnvironment: room.settings.trackEnvironment,
    flags: flagSnapshot(room),
    startedAt,
    players: [...room.players.values()].map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      car: player.car
    }))
  };
}

function cancelCountdown(room) {
  if (room.startTimer) {
    clearTimeout(room.startTimer);
    room.startTimer = null;
  }

  room.startAt = null;
  room.autoStart = false;

  if (room.status === "countdown") {
    room.status = "waiting";
  }
}

function startCountdown(room, startAt, auto = false) {
  if (room.status !== "waiting") return false;

  if (
    !Number.isFinite(startAt) ||
    startAt < Date.now() + 1000 ||
    startAt > Date.now() + 24 * 60 * 60 * 1000
  ) {
    return false;
  }

  cancelCountdown(room);

  room.status = "countdown";
  room.startAt = startAt;
  room.autoStart = auto;

  broadcastRoom(room);

  const delay = startAt - Date.now();

  room.startTimer = setTimeout(() => {
    if (!rooms.has(room.code)) return;
    if (room.status !== "countdown") return;

    room.status = "racing";
    room.startTimer = null;
    room.startAt = null;
    room.raceStartedAt = Date.now();

    clearTimeout(room.finishTimer);
    room.finishTimer = null;

    for (const player of room.players.values()) {
      player.vehicleState = null;
      player.raceLap = 0;
      player.raceProgress = 0;
      player.finishMs = null;
      player.bestLapMs = null;
      player.penaltyMs = 0;
      player.pits = 0;
      player.lastIncidentAt = 0;
    }

    clearFlags(room);

    broadcast(room, {
      type: "match-started",
      race: getRaceInfo(room)
    });

    broadcastRoom(room);
  }, Math.min(delay, 2147483647));

  broadcast(room, {
    type: "match-starting",
    startAt,
    serverNow: Date.now(),
    settings: { ...room.settings }
  });

  systemChat(
    room,
    auto
      ? "Everyone is ready. Heading to the grid!"
      : delay <= 15000
        ? "Countdown started. Get to your cars!"
        : `Race scheduled to start in ${Math.round(delay / 60000)} min.`
  );

  return true;
}

/** Finishers by time, then everyone else by how far round they got. */
function buildResults(room) {
  const players = [...room.players.values()];
  const finished = players
    .filter((p) => p.finishMs != null)
    .sort((a, b) => a.finishMs - b.finishMs);
  const rest = players
    .filter((p) => p.finishMs == null)
    .sort((a, b) => (b.raceLap || 0) + (b.raceProgress || 0) - ((a.raceLap || 0) + (a.raceProgress || 0)));

  return [...finished, ...rest].map((p, index) => ({
    place: index + 1,
    playerId: p.id,
    name: p.name,
    color: p.color,
    timeMs: p.finishMs ?? null,
    bestLapMs: p.bestLapMs ?? null,
    lap: p.raceLap || 0,
    pits: p.pits || 0,
    penaltyMs: p.penaltyMs || 0
  }));
}

/** Everyone still here has finished? Hold the results, then go back to the room. */
function checkAllFinished(room) {
  if (room.status !== "racing") return;
  const online = [...room.players.values()].filter((p) => p.connected);
  const finishedCount = online.filter((p) => p.finishMs != null).length;
  if (!finishedCount) return;

  if (finishedCount === online.length) {
    clearTimeout(room.finishTimer);
    room.finishTimer = setTimeout(() => endRace(room, "Race complete. Back in the LAN room."), RESULTS_HOLD_MS);
  } else if (!room.finishTimer) {
    room.finishTimer = setTimeout(
      () => endRace(room, "Time's up. Race complete. Back in the LAN room."),
      FINISH_GRACE_MS
    );
  }
}

/** All connected drivers pressed READY: start without waiting for the host. */
function checkAutoStart(room) {
  if (room.status !== "waiting") return;
  const online = [...room.players.values()].filter((p) => p.connected);
  if (online.length === 0 || !online.every((p) => p.ready)) return;
  startCountdown(room, Date.now() + AUTO_START_MS, true);
}

function endRace(room, reason) {
  if (room.status !== "racing") return false;

  clearTimeout(room.finishTimer);
  room.finishTimer = null;

  const results = buildResults(room);
  clearFlags(room);

  room.status = "waiting";
  room.raceStartedAt = null;

  for (const player of room.players.values()) {
    player.vehicleState = null;
    player.ready = false;
  }

  broadcast(room, { type: "race-ended", reason: reason || null, results });
  broadcastRoom(room);
  systemChat(room, reason || "Race finished. Back in the LAN room.");

  return true;
}

function isHost(room, playerId, socket) {
  return (
    room.hostId === playerId &&
    room.players.get(playerId)?.socket === socket
  );
}

function setHost(room, newHostId) {
  room.hostId = newHostId;

  broadcast(room, {
    type: "host-changed",
    hostId: newHostId
  });

  const host = room.players.get(newHostId);
  if (host) systemChat(room, `${host.name} is now the host.`);
}

function handleSettingsUpdate(room, playerId, socket, settings) {
  if (!isHost(room, playerId, socket)) {
    sendError(socket, "Only the host can change race settings.");
    return;
  }

  if (room.status !== "waiting") {
    sendError(socket, "Race settings are locked after the countdown starts.");
    return;
  }

  if (
    settings.world !== undefined &&
    !WORLDS.includes(settings.world)
  ) {
    sendError(socket, "Invalid world selection.");
    return;
  }

  if (
    settings.timeOfDay !== undefined &&
    !TIMES_OF_DAY.includes(settings.timeOfDay)
  ) {
    sendError(socket, "Invalid time of day.");
    return;
  }

  if (
    settings.trackEnvironment !== undefined &&
    !TRACK_ENVIRONMENTS.includes(settings.trackEnvironment)
  ) {
    sendError(socket, "Invalid track environment.");
    return;
  }

  if (settings.laps !== undefined && !LAP_OPTIONS.includes(settings.laps)) {
    sendError(socket, "Invalid lap count.");
    return;
  }

  if (settings.laps !== undefined) {
    room.settings.laps = settings.laps;
  }

  if (settings.world !== undefined) {
    room.settings.world = settings.world;
  }

  if (settings.timeOfDay !== undefined) {
    room.settings.timeOfDay = settings.timeOfDay;
  }

  if (settings.trackEnvironment !== undefined) {
    room.settings.trackEnvironment = settings.trackEnvironment;
  }

  broadcastRoom(room);

  broadcast(room, {
    type: "settings-update",
    settings: { ...room.settings }
  });
}

function handleChat(room, playerId, socket, value) {
  const player = room.players.get(playerId);

  if (!player || player.socket !== socket) return;

  const content = cleanChat(value);

  if (!content) return;

  const now = Date.now();

  if (now - player.lastChatAt < 700) {
    sendError(socket, "Please wait before sending another message.", "rate-limit");
    return;
  }

  player.lastChatAt = now;
  player.typing = false;

  pushChat(room, {
    id: crypto.randomUUID(),
    playerId,
    playerName: player.name,
    color: player.color,
    text: content,
    sentAt: now
  });
}

/** Removes a player for good (left, kicked, or grace period ran out). */
function removePlayer(room, playerId, reasonText) {
  const player = room.players.get(playerId);
  if (!player) return;

  clearTimeout(player.graceTimer);
  room.players.delete(playerId);

  if (room.players.size === 0) {
    deleteRoom(room);
    return;
  }

  if (reasonText) systemChat(room, reasonText);

  if (room.hostId === playerId) {
    const wasCountingDown = room.status === "countdown";
    cancelCountdown(room);

    const nextHost =
      [...room.players.values()].find((p) => p.connected) ||
      room.players.values().next().value;

    setHost(room, nextHost.id);

    if (wasCountingDown) {
      broadcast(room, {
        type: "match-cancelled",
        reason: "The host left, so the countdown was cancelled."
      });
    }
  }

  broadcastRoom(room);
  checkAutoStart(room);
  checkAllFinished(room);
}

function serveGameFile(req, res) {
  let pathname;

  try {
    pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname
    );
  } catch {
    res.writeHead(400);
    res.end("Invalid URL");
    return;
  }

  const requestedPath =
    pathname === "/" ? "/index.html" : pathname;

  const filePath = path.resolve(
    DIST_DIR,
    `.${requestedPath}`
  );

  if (
    filePath !== DIST_DIR &&
    !filePath.startsWith(DIST_DIR + path.sep)
  ) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".ico": "image/x-icon",
    ".wasm": "application/wasm"
  };

  let servePath = filePath;

  if (!fs.existsSync(servePath) || !fs.statSync(servePath).isFile()) {
    if (path.extname(pathname)) {
      res.writeHead(404);
      res.end("File not found");
      return;
    }

    servePath = path.join(DIST_DIR, "index.html");
  }

  if (!fs.existsSync(servePath)) {
    res.writeHead(404);
    res.end("Game files not found. Build the game first.");
    return;
  }

  const extension = path.extname(servePath).toLowerCase();

  res.writeHead(200, {
    "Content-Type": mimeTypes[extension] || "application/octet-stream"
  });

  fs.createReadStream(servePath).pipe(res);
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === "GET" && req.url === "/api/lan/info") {
    const ip = getLocalIP();

    return sendJson(res, 200, {
      ip,
      port: PORT,
      frontendPort: FRONTEND_PORT,
      joinBaseUrl: `http://${ip}:${FRONTEND_PORT}`,
      serverVersion: SERVER_VERSION,
      maxPlayers: MAX_ROOM_SIZE,
      playerCapacities: PLAYER_CAPACITIES,
      colors: PLAYER_COLORS,
      emotes: EMOTES,
      cars: CAR_IDS,
      lapOptions: LAP_OPTIONS
    });
  }

  if (req.method === "GET" && req.url === "/api/lan/rooms") {
    return sendJson(res, 200, { sessions: listSessions() });
  }

  if (req.method === "POST" && req.url === "/api/lan/rooms") {
    let body = "";
    let tooLarge = false;

    req.on("data", (chunk) => {
      body += chunk;

      if (body.length > 5000 && !tooLarge) {
        tooLarge = true;
        sendJson(res, 413, { error: "Request too large." });
        req.destroy();
      }
    });

    req.on("end", () => {
      if (tooLarge) return;

      let requestBody = {};

      try {
        requestBody = JSON.parse(body || "{}");

        if (
          !requestBody ||
          typeof requestBody !== "object" ||
          Array.isArray(requestBody)
        ) {
          throw new Error("Invalid request.");
        }
      } catch {
        return sendJson(res, 400, { error: "Invalid request." });
      }

      const settings = {
        timeOfDay: requestBody.timeOfDay || "day",
        trackEnvironment: requestBody.trackEnvironment || "f1-track",
        maxPlayers: requestBody.maxPlayers ?? 8,
        laps: requestBody.laps ?? DEFAULT_LAPS
      };

      if (!LAP_OPTIONS.includes(settings.laps)) {
        return sendJson(res, 400, { error: "Invalid lap count." });
      }

      if (!TIMES_OF_DAY.includes(settings.timeOfDay)) {
        return sendJson(res, 400, { error: "Invalid time selection." });
      }

      if (!TRACK_ENVIRONMENTS.includes(settings.trackEnvironment)) {
        return sendJson(res, 400, { error: "Invalid environment selection." });
      }

      if (!PLAYER_CAPACITIES.includes(settings.maxPlayers)) {
        return sendJson(res, 400, {
          error: "Invalid racer capacity. Choose a supported room size."
        });
      }

      const room = createRoom(settings);
      const ip = getLocalIP();

      broadcastSessions();

      return sendJson(res, 201, {
        roomCode: room.code,
        joinUrl: `http://${ip}:${FRONTEND_PORT}/?lan=${room.code}`,
        maxPlayers: room.maxPlayers,
        settings: { ...room.settings }
      });
    });

    return;
  }

  if (
    req.method === "GET" &&
    process.env.OVERDRIVE_DEV !== "1"
  ) {
    return serveGameFile(req, res);
  }

  sendJson(res, 404, { error: "Not found." });
});

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 16 * 1024
});

server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/lan") {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

// Drop sockets that stopped answering (phone locked, Wi-Fi gone) so their
// seat goes into the resume grace period instead of hanging forever.
const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }

    client.isAlive = false;
    try {
      client.ping();
    } catch {
      /* socket already closing */
    }
  }
}, HEARTBEAT_MS);

wss.on("close", () => clearInterval(heartbeat));

function sendJoined(socket, room, player) {
  send(socket, {
    type: "joined",
    serverVersion: SERVER_VERSION,
    playerId: player.id,
    resumeToken: player.resumeToken,
    room: getRoomSnapshot(room),
    isHost: room.hostId === player.id,
    chatHistory: room.chat
  });

  if (room.status === "countdown" && room.startAt) {
    send(socket, {
      type: "match-starting",
      startAt: room.startAt,
      serverNow: Date.now(),
      settings: { ...room.settings }
    });
  }

  if (room.status === "racing") {
    send(socket, {
      type: "match-started",
      race: getRaceInfo(room)
    });

    send(socket, {
      type: "vehicle-snapshot",
      vehicles: [...room.players.values()]
        .filter((entry) => entry.vehicleState && entry.id !== player.id)
        .map((entry) => ({ playerId: entry.id, state: entry.vehicleState }))
    });
  }
}

wss.on("connection", (socket) => {
  let joinedRoom = null;
  let playerId = null;

  socket.isAlive = true;
  socket.on("pong", () => {
    socket.isAlive = true;
  });

  const getMe = () => {
    if (!joinedRoom || !playerId) return null;
    const player = joinedRoom.players.get(playerId);
    return player && player.socket === socket ? player : null;
  };

  socket.on("message", (raw) => {
    socket.isAlive = true;

    let message;

    try {
      message = JSON.parse(raw.toString());
    } catch {
      sendError(socket, "Invalid message.");
      return;
    }

    if (!message || typeof message.type !== "string") {
      sendError(socket, "Invalid message format.");
      return;
    }

    if (message.type === "list-rooms") {
      send(socket, {
        type: "session-list",
        sessions: listSessions()
      });

      return;
    }

    if (message.type === "join") {
      if (joinedRoom) {
        sendError(socket, "You have already joined a room.");
        return;
      }

      const code = String(message.roomCode || "")
        .toUpperCase()
        .trim();

      const room = rooms.get(code);

      if (!room) {
        sendError(socket, "Room not found. Check the room code.", "join-failed");
        return;
      }

      // ---- Resume a seat after a refresh / dropped connection ----
      const token =
        typeof message.resumeToken === "string" ? message.resumeToken : "";

      const resumable = token
        ? [...room.players.values()].find((p) => p.resumeToken === token)
        : null;

      if (resumable) {
        const old = resumable.socket;
        clearTimeout(resumable.graceTimer);
        resumable.graceTimer = null;
        resumable.socket = socket;
        resumable.connected = true;
        playerId = resumable.id;
        joinedRoom = room;

        if (old && old !== socket && old.readyState === WebSocket.OPEN) {
          old.close(4000, "Replaced by a newer connection");
        }

        sendJoined(socket, room, resumable);
        broadcastRoom(room);
        return;
      }

      if (room.status === "countdown") {
        sendError(
          socket,
          "This session is counting down. Try again when the race begins.",
          "join-failed"
        );
        return;
      }

      if (room.players.size >= room.maxPlayers) {
        sendError(socket, "This room is full.", "join-failed");
        return;
      }

      playerId = crypto.randomUUID();
      joinedRoom = room;
      clearTimeout(room.emptyTimer);

      const player = {
        id: playerId,
        name: cleanName(message.playerName),
        connected: true,
        ready: false,
        color: pickColor(room),
        car: CAR_IDS.includes(message.car) ? message.car : DEFAULT_CAR,
        pos: spawnPosition(room.players.size),
        socket,
        resumeToken: crypto.randomBytes(16).toString("hex"),
        graceTimer: null,
        lastChatAt: 0,
        lastVehicleAt: 0,
        lastMoveAt: 0,
        lastEmoteAt: 0,
        lastTypingAt: 0,
        vehicleState: null,
        raceLap: 0,
        raceProgress: 0,
        finishMs: null,
        bestLapMs: null
      };

      room.players.set(playerId, player);

      if (!room.hostId || !room.players.has(room.hostId)) {
        room.hostId = playerId;
      }

      sendJoined(socket, room, player);
      broadcastRoom(room);
      systemChat(room, `${player.name} entered the LAN room.`);
      return;
    }

    const me = getMe();
    if (!me) return;
    const room = joinedRoom;

    switch (message.type) {
      case "ping": {
        send(socket, { type: "pong", serverNow: Date.now() });
        return;
      }

      case "vehicle-state": {
        if (room.status !== "racing") return;

        const now = Date.now();
        if (now - (me.lastVehicleAt || 0) < 40) return;

        const state = message.state;
        if (!state || typeof state !== "object") return;

        const values = [state.x, state.z, state.yaw, state.speed, state.steering];
        if (!values.every(Number.isFinite)) return;
        if (Math.abs(state.x) > 5000 || Math.abs(state.z) > 5000) return;
        if (Math.abs(state.speed) > 120 || Math.abs(state.steering) > 1) return;

        me.lastVehicleAt = now;
        me.vehicleState = {
          x: state.x,
          z: state.z,
          yaw: ((state.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
          speed: state.speed,
          steering: state.steering,
          nitro: state.nitro === true,
          lap: Number.isInteger(state.lap) ? clamp(state.lap, 0, room.settings.laps + 1) : me.raceLap,
          progress: Number.isFinite(state.progress) ? clamp(state.progress, 0, 1) : me.raceProgress,
          finished: me.finishMs != null,
          pit: state.pit === true,
          tyre: ["S", "M", "H"].includes(state.tyre) ? state.tyre : "M",
          updatedAt: now
        };
        me.raceLap = me.vehicleState.lap;
        me.raceProgress = me.vehicleState.progress;

        broadcast(room, {
          type: "vehicle-state",
          playerId: me.id,
          state: me.vehicleState
        }, me.id);
        return;
      }

      // ---- LAN room: avatar walking around the 3D lobby ----
      case "lobby-move": {
        const now = Date.now();
        if (now - me.lastMoveAt < 40) return;

        const { x, z, yaw } = message;
        if (![x, z, yaw].every(Number.isFinite)) return;

        me.lastMoveAt = now;
        me.pos = {
          x: clamp(x, -LOBBY_BOUNDS.x, LOBBY_BOUNDS.x),
          z: clamp(z, -LOBBY_BOUNDS.z, LOBBY_BOUNDS.z),
          yaw: ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        };

        broadcast(room, {
          type: "lobby-move",
          playerId: me.id,
          pos: me.pos
        }, me.id);
        return;
      }

      case "set-ready": {
        const ready = message.ready === true;

        // Un-readying during an auto countdown stops it.
        if (room.status === "countdown" && room.autoStart && !ready) {
          me.ready = false;
          cancelCountdown(room);
          broadcastRoom(room);
          broadcast(room, {
            type: "match-cancelled",
            reason: `${me.name} isn't ready. Countdown stopped.`
          });
          systemChat(room, `${me.name} isn't ready. Countdown stopped.`);
          return;
        }

        if (room.status !== "waiting") return;
        me.ready = ready;
        broadcastRoom(room);
        checkAutoStart(room);
        return;
      }

      case "incident": {
        if (room.status !== "racing" || room.flags.red) return;
        const now = Date.now();
        if (now - (me.lastIncidentAt || 0) < 3000) return;
        const sector = Number(message.sector);
        if (![0, 1, 2].includes(sector)) return;
        me.lastIncidentAt = now;
        raiseYellow(room, sector, me.name);
        return;
      }

      case "red-flag": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can show the red flag.");
          return;
        }
        if (room.status !== "racing") return;
        const on = message.on === true;
        if (room.flags.red === on) return;
        room.flags.red = on;
        if (on) {
          broadcastFlags(room, { kind: "red", text: "RED FLAG. Race suspended. Slow down." });
          systemChat(room, "🟥 Red flag: race suspended.");
        } else {
          for (const t of Object.values(room.yellowTimers)) clearTimeout(t);
          room.yellowTimers = {};
          room.flags.yellow = {};
          broadcastFlags(room, { kind: "green", text: "GREEN FLAG. Racing resumes!" });
          systemChat(room, "🟩 Green flag: racing resumes.");
        }
        return;
      }

      case "race-finish": {
        if (room.status !== "racing" || me.finishMs != null) return;
        if (room.flags.red) {
          sendError(socket, "Red flag: the race is suspended, finish doesn't count.");
          return;
        }
        const goAt = (room.raceStartedAt || Date.now()) + GRID_HOLD_MS;
        const elapsed = Date.now() - goAt;
        if (elapsed < 5000) return; // can't finish 3 laps in 5 seconds

        me.penaltyMs = Number.isFinite(message.penaltyMs)
          ? clamp(Math.round(message.penaltyMs), 0, MAX_PENALTY_MS)
          : 0;
        me.pits = Number.isInteger(message.pits) ? clamp(message.pits, 0, 20) : 0;
        me.finishMs = elapsed + me.penaltyMs;
        me.raceLap = room.settings.laps;
        me.raceProgress = 1;
        if (Number.isFinite(message.bestLapMs) && message.bestLapMs > 1000) {
          me.bestLapMs = Math.round(message.bestLapMs);
        }

        broadcast(room, { type: "race-results", results: buildResults(room), finished: false });
        checkAllFinished(room);
        return;
      }

      case "set-color": {
        if (!PLAYER_COLORS.includes(message.color)) {
          sendError(socket, "Invalid color.");
          return;
        }

        const takenBy = [...room.players.values()].find(
          (p) => p.id !== me.id && p.color === message.color
        );

        if (takenBy && room.players.size <= PLAYER_COLORS.length) {
          sendError(socket, `${takenBy.name} already uses that color.`);
          return;
        }

        me.color = message.color;
        broadcastRoom(room);
        return;
      }

      case "set-car": {
        if (!CAR_IDS.includes(message.car)) {
          sendError(socket, "Unknown car.");
          return;
        }
        if (room.status !== "waiting") {
          sendError(socket, "You can change car once this race is over.");
          return;
        }
        me.car = message.car;
        broadcastRoom(room);
        return;
      }

      case "emote": {
        if (!EMOTES.includes(message.emote)) return;

        const now = Date.now();
        if (now - me.lastEmoteAt < 1200) return;
        me.lastEmoteAt = now;

        broadcast(room, {
          type: "emote",
          playerId: me.id,
          emote: message.emote,
          at: now
        });
        return;
      }

      case "typing": {
        const now = Date.now();
        const typing = message.typing === true;
        if (typing && now - me.lastTypingAt < 1500) return;
        me.lastTypingAt = typing ? now : 0;

        broadcast(room, {
          type: "typing",
          playerId: me.id,
          typing
        }, me.id);
        return;
      }

      case "chat-message": {
        handleChat(room, me.id, socket, message.text);
        return;
      }

      case "update-settings": {
        handleSettingsUpdate(room, me.id, socket, message.settings || {});
        return;
      }

      case "kick-player":
      case "transfer-host": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can do that.");
          return;
        }

        const target = room.players.get(String(message.playerId || ""));

        if (!target || target.id === me.id) {
          sendError(socket, "Player not found.");
          return;
        }

        if (message.type === "transfer-host") {
          setHost(room, target.id);
          broadcastRoom(room);
          return;
        }

        send(target.socket, {
          type: "kicked",
          message: "The host removed you from the room."
        });

        const targetSocket = target.socket;
        removePlayer(room, target.id, `${target.name} was removed by the host.`);

        if (targetSocket && targetSocket.readyState === WebSocket.OPEN) {
          targetSocket.close(4001, "Kicked");
        }
        return;
      }

      case "start-match": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can start the match.");
          return;
        }

        if (room.status !== "waiting") {
          sendError(socket, "This match has already started or is counting down.");
          return;
        }

        const startInSeconds = Number(message.startInSeconds);

        if (!START_DELAYS.includes(startInSeconds)) {
          sendError(socket, "Invalid match start delay.");
          return;
        }

        // "Start now" still gives everyone a 5-second light sequence.
        const startAt = Date.now() + Math.max(startInSeconds * 1000, 5000);

        if (!startCountdown(room, startAt)) {
          sendError(socket, "Could not schedule the match.");
        }
        return;
      }

      case "schedule-match": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can schedule the match.");
          return;
        }

        if (room.status !== "waiting") {
          sendError(socket, "The match cannot be rescheduled now.");
          return;
        }

        if (!startCountdown(room, Number(message.startAt))) {
          sendError(
            socket,
            "Invalid schedule. Choose a time between 1 second and 24 hours from now."
          );
        }
        return;
      }

      case "cancel-match": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can cancel the countdown.");
          return;
        }

        if (room.status !== "countdown") {
          sendError(socket, "There is no active countdown.");
          return;
        }

        cancelCountdown(room);
        broadcastRoom(room);
        broadcast(room, { type: "match-cancelled" });
        systemChat(room, "The host cancelled the countdown.");
        return;
      }

      case "end-race": {
        if (!isHost(room, me.id, socket)) {
          sendError(socket, "Only the host can end the race.");
          return;
        }

        if (!endRace(room, `${me.name} ended the race. Welcome back to the LAN room.`)) {
          sendError(socket, "There is no race running.");
        }
        return;
      }

      case "leave-room": {
        const name = me.name;
        joinedRoom = null;
        playerId = null;
        removePlayer(room, me.id, `${name} left the room.`);
        socket.close(1000, "Left room");
        return;
      }

      default:
        return;
    }
  });

  socket.on("close", () => {
    const me = getMe();
    if (!me) return;

    const room = joinedRoom;

    // Keep the seat warm for a bit so a refresh or Wi-Fi blip doesn't kick them.
    me.connected = false;
    me.typing = false;
    broadcastRoom(room);
    checkAutoStart(room);
    checkAllFinished(room);

    me.graceTimer = setTimeout(() => {
      if (room.players.get(me.id) === me && !me.connected) {
        removePlayer(room, me.id, `${me.name} disconnected.`);
      }
    }, RESUME_GRACE_MS);
  });

  socket.on("error", (error) => {
    console.error("LAN socket error:", error.message);
  });
});

if (require.main === module || process.env.OVERDRIVE_AUTOSTART !== "0") {
  server.listen(PORT, "0.0.0.0", () => {
    console.log("");
    console.log("======================================");
    console.log("       PROJECT OVERDRIVE");
    console.log(`       HYBRID LAN SERVER v${SERVER_VERSION}`);
    console.log("======================================");
    console.log("");
    console.log(`Local server: http://localhost:${PORT}`);
    console.log(`Network IP:   ${getLocalIP()}`);
    console.log(`WebSocket:    ws://${getLocalIP()}:${PORT}/lan`);
    console.log(`Maximum room size: ${MAX_ROOM_SIZE}`);
    console.log(`Selectable room sizes: ${PLAYER_CAPACITIES.join(", ")}`);
    console.log("");
    console.log("Session browser: ACTIVE");
    console.log("LAN room (3D lobby): ACTIVE");
    console.log("Lobby chat + emotes: ACTIVE");
    console.log("Ready-up + host controls: ACTIVE");
    console.log("Race scheduling: ACTIVE");
    console.log(`Seat resume window: ${RESUME_GRACE_MS / 1000}s`);
    console.log(
      process.env.OVERDRIVE_DEV === "1"
        ? "Mode: DEVELOPMENT"
        : "Mode: DESKTOP / BROWSER HOST"
    );
    console.log("");
    console.log("Waiting for drivers...");
    console.log("");
  });
}

server.on("error", (error) => {
  console.error("LAN server failed:", error.message);
});

module.exports = {
  server,
  wss
};
