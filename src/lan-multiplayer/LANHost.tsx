import { useState } from "react";
import {
  DEFAULT_LAPS,
  LAP_OPTIONS,
  PLAYER_CAPACITIES,
  type HostSettings,
  type TimeOfDay,
  type TrackEnvironment,
} from "./lanServer";

type LANHostProps = {
  disabled: boolean;
  loading: boolean;
  canCreate: boolean;
  onCreate: (settings: HostSettings) => void;
};

/** Card 02 on the LAN menu: pick the race setup and open a LAN room. */
export default function LANHost({ disabled, loading, canCreate, onCreate }: LANHostProps) {
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("night");
  const [trackEnvironment, setTrackEnvironment] = useState<TrackEnvironment>("f1-track");
  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [laps, setLaps] = useState<number>(DEFAULT_LAPS);

  return (
    <div className="pw-card pw-card--host">
      <div className="pw-card-head">
        <span className="pw-num">02</span>
        <h2>HOST</h2>
        <span className="pw-tag">GARAGE</span>
      </div>

      <p className="pw-copy">
        Open a LAN room on this device. Friends on the same Wi-Fi or hotspot walk
        into your room, chat, ready up, then race with your settings.
      </p>

      <div className="pw-settings">
        <label className="pw-setting">
          <span>TIME OF DAY</span>
          <select
            className="pw-select"
            value={timeOfDay}
            disabled={disabled || loading}
            onChange={(event) => setTimeOfDay(event.target.value as TimeOfDay)}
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
            value={trackEnvironment}
            disabled={disabled || loading}
            onChange={(event) => setTrackEnvironment(event.target.value as TrackEnvironment)}
          >
            <option value="f1-track">F1 TRACK</option>
            <option value="normal-road">NORMAL ROAD</option>
          </select>
        </label>

        <label className="pw-setting">
          <span>RACE LENGTH</span>
          <select
            className="pw-select"
            value={laps}
            disabled={disabled || loading}
            onChange={(event) => setLaps(Number(event.target.value))}
          >
            {LAP_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} LAPS
              </option>
            ))}
          </select>
        </label>

        <label className="pw-setting">
          <span>ROOM SIZE</span>
          <select
            className="pw-select"
            value={maxPlayers}
            disabled={disabled || loading}
            onChange={(event) => setMaxPlayers(Number(event.target.value))}
          >
            {PLAYER_CAPACITIES.map((capacity) => (
              <option key={capacity} value={capacity}>
                {capacity} DRIVERS
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        className="pw-btn pw-btn--launch"
        type="button"
        disabled={disabled || loading || !canCreate}
        onClick={() => onCreate({ timeOfDay, trackEnvironment, maxPlayers, laps })}
      >
        <span>{loading ? "IGNITION..." : "OPEN LAN ROOM"}</span>
        <b aria-hidden="true">▶▶</b>
      </button>
    </div>
  );
}
