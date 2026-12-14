import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  ROOM_CODE_LENGTH,
  fetchSessions,
  sanitizeCode,
  type Session,
} from "./lanServer";

type LANJoinProps = {
  code: string;
  onCodeChange: (code: string) => void;
  inviteFromUrl: boolean;
  disabled: boolean;
  loading: boolean;
  canJoin: boolean;
  onJoin: (code: string) => void;
  port?: number;
};

const SCAN_INTERVAL_MS = 4000;

/** Card 03 on the LAN menu: type a code, or pick a room the network scan found. */
export default function LANJoin({
  code,
  onCodeChange,
  inviteFromUrl,
  disabled,
  loading,
  canJoin,
  onJoin,
  port,
}: LANJoinProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [scanState, setScanState] = useState<"scanning" | "ok" | "offline">("scanning");

  const scan = useCallback(async () => {
    try {
      setSessions(await fetchSessions(port));
      setScanState("ok");
    } catch {
      setScanState("offline");
    }
  }, [port]);

  useEffect(() => {
    if (disabled) return;
    scan();
    const timer = window.setInterval(scan, SCAN_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [disabled, scan]);

  const clean = sanitizeCode(code);

  function submit(event: FormEvent) {
    event.preventDefault();
    onJoin(clean);
  }

  return (
    <form className={`pw-card ${inviteFromUrl ? "pw-card--invite" : ""}`} onSubmit={submit}>
      <div className="pw-card-head">
        <span className="pw-num">03</span>
        <h2>JOIN</h2>
        <span className="pw-tag">{inviteFromUrl ? "INVITE" : "GRID"}</span>
      </div>

      <label className="pw-label" htmlFor="pw-code">
        ROOM CODE
        <span>
          {clean.length}/{ROOM_CODE_LENGTH}
        </span>
      </label>

      <div className="pw-code-wrap">
        <input
          id="pw-code"
          className="pw-input pw-input--code"
          value={code}
          maxLength={ROOM_CODE_LENGTH}
          onChange={(event) => onCodeChange(sanitizeCode(event.target.value))}
          placeholder="······"
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </div>

      <button
        className="pw-btn pw-btn--launch"
        type="submit"
        disabled={disabled || loading || !canJoin || clean.length !== ROOM_CODE_LENGTH}
      >
        <span>{loading ? "LINKING..." : "JOIN ROOM"}</span>
        <b aria-hidden="true">▶▶</b>
      </button>

      <div className="lr-scan">
        <div className="lr-scan-head">
          <span>ROOMS ON THIS NETWORK</span>
          <em className={`lr-scan-state lr-scan-state--${scanState}`}>
            {scanState === "offline" ? "SERVER OFFLINE" : scanState === "ok" ? "LIVE" : "SCANNING"}
          </em>
        </div>

        {sessions.length === 0 ? (
          <p className="pw-hint">
            {scanState === "offline"
              ? "No LAN server found at this address. The host has to start it first."
              : "No open rooms yet. Host one, or wait for a friend to open theirs."}
          </p>
        ) : (
          <ul className="lr-sessions">
            {sessions.map((session) => (
              <li key={session.roomCode}>
                <button
                  type="button"
                  className="lr-session"
                  disabled={disabled || loading || !canJoin || !session.acceptingPlayers}
                  onClick={() => {
                    onCodeChange(session.roomCode);
                    onJoin(session.roomCode);
                  }}
                >
                  <span className="lr-session-code">{session.roomCode}</span>
                  <span className="lr-session-host">{session.hostName}'s room</span>
                  <span className="lr-session-meta">
                    {session.timeOfDay.toUpperCase()} ·{" "}
                    {session.trackEnvironment === "f1-track" ? "F1" : "ROAD"}
                  </span>
                  <span className="lr-session-count">
                    {session.playerCount}/{session.maxPlayers}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
