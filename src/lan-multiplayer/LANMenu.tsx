import { useEffect, useState } from "react";
import LANHost from "./LANHost";
import LANJoin from "./LANJoin";
import LANLobby from "./LANLobby";
import LANRaceScene from "./LANRaceScene";
import { lanStyles } from "./lanStyles";
import {
  LAN_PORT,
  NAME_MAX_LENGTH,
  ROOM_CODE_LENGTH,
  loadStoredName,
  sanitizeCode,
  sanitizeName,
  storeName,
  useLanRoom,
} from "./lanServer";

type LANMenuProps = {
  onBack: () => void;
  onHost?: (playerName: string) => void;
  onJoin?: (playerName: string, roomCode: string) => void;
};

/**
 * LAN entry point.
 *  - Menu:     driver name, host a room, join by code / network scan
 *  - LAN room: 3D lobby with chat, emotes, ready-up, race control, invite
 *  - Race:     LANRaceScene for everyone at once
 */
export default function LANMenu({ onBack, onHost, onJoin }: LANMenuProps) {
  const lan = useLanRoom(LAN_PORT);
  const { status, room, isHost, isActive, loading, notice, actions } = lan;

  const [playerName, setPlayerName] = useState(loadStoredName);
  const [roomCode, setRoomCode] = useState("");
  const [inviteFromUrl, setInviteFromUrl] = useState(false);
  const [announcedRoom, setAnnouncedRoom] = useState<string | null>(null);

  const trimmedName = playerName.trim();
  const statusKey = status.replace(/\s+/g, "-").toLowerCase();

  useEffect(() => storeName(playerName), [playerName]);

  // ?lan=CODE invite links
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("lan");
    if (!code) return;
    const clean = sanitizeCode(code);
    setRoomCode(clean);
    if (clean.length === ROOM_CODE_LENGTH) {
      setInviteFromUrl(true);
      lan.notify(`Invite found for room ${clean}. Check your name, then press JOIN ROOM.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the old onHost / onJoin callbacks working (fires once per room).
  useEffect(() => {
    if (status !== "CONNECTED" || !room || announcedRoom === room.roomCode) return;
    setAnnouncedRoom(room.roomCode);
    setInviteFromUrl(false);
    if (isHost) onHost?.(trimmedName || "Driver");
    else onJoin?.(trimmedName || "Driver", room.roomCode);
  }, [status, room, isHost, announcedRoom, onHost, onJoin, trimmedName]);

  useEffect(() => {
    if (!room) setAnnouncedRoom(null);
  }, [room]);

  /* ---------------- race screen ---------------- */
  if (lan.raceData && lan.raceViewOpen) {
    return (
      <main className="pw pw-race lrr-page">
        <style>{lanStyles}</style>
        <LANRaceScene
          race={lan.raceData}
          myId={lan.myId}
          remoteVehicles={lan.remoteVehicles}
          results={lan.results}
          flags={lan.flags}
          flagEvent={lan.flagEvent}
          onIncident={actions.reportIncident}
          sendVehicleState={actions.sendVehicleState}
          onFinish={actions.finishRace}
          onExit={() => lan.setRaceViewOpen(false)}
        />
        {isHost && (
          <div className="lrr-host">
            <button
              type="button"
              className={lan.flags.red ? "is-green" : "is-red"}
              onClick={() => actions.setRedFlag(!lan.flags.red)}
              title="Race director: suspend or resume the race"
            >
              {lan.flags.red ? "🟩 GREEN FLAG · RESUME" : "🟥 RED FLAG"}
            </button>
            <button type="button" onClick={actions.endRace}>
              END RACE
            </button>
          </div>
        )}
        {status !== "CONNECTED" && <div className="lrr-conn">{status}…</div>}
      </main>
    );
  }

  /* ---------------- LAN room ---------------- */
  if (room) {
    return (
      <main className={`pw pw--room pw--${statusKey}`}>
        <style>{lanStyles}</style>
        <div className="pw-scan" aria-hidden="true" />
        <div className="pw-edge pw-edge--l" aria-hidden="true" />
        <div className="pw-edge pw-edge--r" aria-hidden="true" />

        <header className="pw-top" style={{ maxWidth: 1380, marginBottom: 18 }}>
          <button className="pw-btn pw-btn--ghost" onClick={actions.leave} type="button">
            <span aria-hidden="true">◀</span> LEAVE ROOM
          </button>
          <div className="pw-brand">
            <span className="pw-brand-mark" aria-hidden="true" />
            <div>
              <strong>PROJECT OVERDRIVE</strong>
              <small>LAN ROOM · {isHost ? "YOU ARE HOST" : "GUEST"}</small>
            </div>
          </div>
          <div className={`pw-chip pw-chip--${statusKey}`} role="status" aria-live="polite">
            <span className="pw-chip-dot" aria-hidden="true" />
            {status}
          </div>
        </header>

        <LANLobby api={lan} />

        {notice.text && <Notice text={notice.text} tone={notice.tone} />}
      </main>
    );
  }

  /* ---------------- menu ---------------- */
  const litLights = status === "CONNECTION FAILED" ? 5 : isActive ? 3 : 0;

  return (
    <main className={`pw pw--${statusKey}`}>
      <style>{lanStyles}</style>
      <div className="pw-scan" aria-hidden="true" />
      <div className="pw-edge pw-edge--l" aria-hidden="true" />
      <div className="pw-edge pw-edge--r" aria-hidden="true" />

      <header className="pw-top">
        <button className="pw-btn pw-btn--ghost" onClick={onBack} type="button">
          <span aria-hidden="true">◀</span> PIT EXIT
        </button>
        <div className="pw-brand">
          <span className="pw-brand-mark" aria-hidden="true" />
          <div>
            <strong>PROJECT OVERDRIVE</strong>
            <small>LAN PADDOCK · SESSION CONTROL</small>
          </div>
        </div>
        <div className={`pw-chip pw-chip--${statusKey}`} role="status" aria-live="polite">
          <span className="pw-chip-dot" aria-hidden="true" />
          {status}
        </div>
      </header>

      <section className="pw-hero">
        <div className="pw-hero-text">
          <span className="pw-kicker">
            <i /> LOCAL NETWORK MULTIPLAYER <i />
          </span>
          <h1>
            LAN <em>ROOM</em>
          </h1>
          <p>Same Wi-Fi or hotspot. Walk in, chat, ready up, race. Up to 32 drivers.</p>
        </div>

        <div className="pw-lights" aria-label="Start lights">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="pw-light-pod" key={i}>
              <span className={`pw-light ${i < litLights ? "is-on" : ""}`} style={{ animationDelay: `${i * 0.18}s` }} />
              <span className={`pw-light ${i < litLights ? "is-on" : ""}`} style={{ animationDelay: `${i * 0.18}s` }} />
            </div>
          ))}
        </div>
      </section>

      <section className="pw-deck">
        <div className="pw-card">
          <div className="pw-card-head">
            <span className="pw-num">01</span>
            <h2>DRIVER</h2>
            <span className="pw-tag">ID</span>
          </div>
          <label className="pw-label" htmlFor="pw-name">
            CALLSIGN
            <span>
              {playerName.length}/{NAME_MAX_LENGTH}
            </span>
          </label>
          <div className="pw-field">
            <input
              id="pw-name"
              className="pw-input"
              value={playerName}
              maxLength={NAME_MAX_LENGTH}
              onChange={(event) => setPlayerName(sanitizeName(event.target.value))}
              placeholder="DRIVER NAME"
              disabled={isActive}
              autoComplete="nickname"
              spellCheck={false}
            />
          </div>
          <p className="pw-hint">Shown above your avatar in the LAN room and on the race grid.</p>
        </div>

        <LANHost
          disabled={isActive}
          loading={loading && status === "CONNECTING"}
          canCreate={Boolean(trimmedName)}
          onCreate={(settings) => actions.hostRoom(trimmedName, settings)}
        />

        <LANJoin
          code={roomCode}
          onCodeChange={setRoomCode}
          inviteFromUrl={inviteFromUrl}
          disabled={isActive}
          loading={loading}
          canJoin={Boolean(trimmedName)}
          onJoin={(code) => actions.joinRoom(trimmedName, code)}
          port={LAN_PORT}
        />

        <div className="pw-card pw-card--telemetry">
          <div className="pw-card-head">
            <span className="pw-num">04</span>
            <h2>TELEMETRY</h2>
            <span className="pw-tag">LIVE</span>
          </div>
          <dl className="pw-stats">
            <div>
              <dt>LINK</dt>
              <dd>{status === "DISCONNECTED" ? "IDLE" : status}</dd>
            </div>
            <div>
              <dt>SERVER</dt>
              <dd className="pw-mono">
                {lan.addresses.host}:{LAN_PORT}
              </dd>
            </div>
            <div>
              <dt>IN THE ROOM</dt>
              <dd>3D lobby · chat · emotes · ready-up</dd>
            </div>
          </dl>
          <p className="pw-hint">
            The host runs <span className="pw-mono">node server.cjs</span> on their machine. Everyone else just opens the
            invite link or scans the QR code.
          </p>
          <button className="pw-btn pw-btn--abort" type="button" onClick={actions.leave} disabled={!isActive}>
            {status === "RECONNECTING" ? "ABORT RECONNECT" : "CANCEL"}
          </button>
        </div>
      </section>

      {notice.text && <Notice text={notice.text} tone={notice.tone} />}
    </main>
  );
}

function Notice({ text, tone }: { text: string; tone: "info" | "success" | "error" }) {
  return (
    <div className={`pw-msg pw-msg--${tone}`} role="alert" aria-live="assertive">
      <span className="pw-msg-flag" aria-hidden="true" />
      <strong>RACE CONTROL</strong>
      <span>{text}</span>
    </div>
  );
}
