import { useEffect, useState, type ComponentType, type MutableRefObject } from 'react';
import { DUEL_RULES, getDistrict } from '../shared/config';
import type { MatchInfo } from '../shared/protocol';
import type { OpponentSnapshot } from '../useStreetDuel';
import type { CarState } from '../shared/protocol';
import { DuelRace, type DuelRaceProps, type RaceHudInfo } from '../race/DuelRace';
import { fmt } from './WalletBar';

interface Props {
  match: MatchInfo & { goAt: number };
  opponentRef: MutableRefObject<OpponentSnapshot | null>;
  opponentAwayUntil: number | null;
  onState: (s: CarState) => void;
  onQuit: () => void;
  RaceComponent?: ComponentType<DuelRaceProps>;
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function MatchView({ match, opponentRef, opponentAwayUntil, onState, onQuit, RaceComponent = DuelRace }: Props) {
  const district = getDistrict(match.districtId)!;
  const now = useNow(100);
  const [hud, setHud] = useState<RaceHudInfo>({ total: 0, speed: 0, opponentTotal: 0, offRoad: false });
  const [confirmQuit, setConfirmQuit] = useState(false);

  const msToGo = match.goAt - now;
  const showVs = msToGo > DUEL_RULES.countdownMs;
  const count = Math.ceil(msToGo / 1000);
  const showGo = msToGo <= 0 && msToGo > -900;
  const laps = DUEL_RULES.laps;
  const lap = Math.min(laps, Math.floor(Math.max(0, hud.total)) + 1);
  const leading = hud.total >= hud.opponentTotal;
  const finished = hud.total >= laps;
  const awaySecs = opponentAwayUntil ? Math.max(0, Math.ceil((opponentAwayUntil - now) / 1000)) : 0;

  return (
    <div className="sd-match" style={{ ['--accent' as string]: district.accent }}>
      <RaceComponent
        key={match.matchId}
        trackId={district.trackId}
        slot={match.you.slot}
        goAt={match.goAt}
        laps={laps}
        accent={district.accent}
        opponentName={match.opponent.name}
        opponentRef={opponentRef}
        startState={match.yourState}
        onState={onState}
        onHud={setHud}
      />

      {/* HUD */}
      <div className="sd-hud">
        <div className="sd-hud-box">
          <small>LAP</small>
          <b>{lap}/{laps}</b>
        </div>
        <div className={`sd-hud-box ${msToGo > 0 ? '' : leading ? 'sd-lead' : 'sd-behind'}`}>
          <small>POS</small>
          <b>{msToGo > 0 ? '—' : leading ? '1ST' : '2ND'}</b>
        </div>
        <div className="sd-hud-box sd-hud-pot">
          <small>POT</small>
          <b>💵 {fmt(match.pot)}</b>
        </div>
        <button className="sd-btn sd-btn-small sd-btn-ghost sd-quit" onClick={() => setConfirmQuit(true)}>Quit</button>
      </div>
      <div className="sd-speed">
        <b>{Math.round(Math.abs(hud.speed) * 0.36)}</b>
        <small>KM/H</small>
        {hud.offRoad && msToGo < 0 && <span className="sd-offroad">OFF ROAD</span>}
      </div>

      {awaySecs > 0 && (
        <div className="sd-banner">{match.opponent.name} disconnected. They forfeit in {awaySecs}s unless they come back.</div>
      )}
      {finished && <div className="sd-banner sd-banner-ok">FINISHED! Confirming the result…</div>}

      {showVs && (
        <div className="sd-vs">
          <div className="sd-vs-card sd-vs-you">
            <small>YOU</small>
            <b>{match.you.name}</b>
            <span>LV {match.you.level}</span>
          </div>
          <div className="sd-vs-mid">
            <div className="sd-vs-word">VS</div>
            <div className="sd-vs-district">{district.name}</div>
            <div className="sd-vs-pot">WINNER TAKES<b>💵 {fmt(match.pot)}</b></div>
            <div className="sd-vs-bets">Both bet 💵 {fmt(match.bet)} · {laps} laps</div>
          </div>
          <div className="sd-vs-card sd-vs-opp">
            <small>OPPONENT</small>
            <b>{match.opponent.name}</b>
            <span>LV {match.opponent.level}</span>
          </div>
        </div>
      )}
      {!showVs && msToGo > 0 && <div className="sd-count" key={count}>{count}</div>}
      {showGo && <div className="sd-count sd-go">GO!</div>}
      {!showVs && msToGo > 0 && <div className="sd-controls-hint">↑ gas · ↓ brake · ← → steer</div>}

      {confirmQuit && (
        <div className="sd-modal-back" onClick={() => setConfirmQuit(false)}>
          <div className="sd-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Quit the duel?</h3>
            <p className="sd-muted">
              Quitting counts as a loss. {match.opponent.name} takes the 💵 {fmt(match.pot)} pot.
            </p>
            <div className="sd-row">
              <button className="sd-btn" onClick={() => setConfirmQuit(false)}>Keep racing</button>
              <button className="sd-btn sd-btn-danger" onClick={() => { setConfirmQuit(false); onQuit(); }}>
                Quit & forfeit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
