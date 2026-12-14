import { useEffect, useState } from 'react';
import { getDistrict } from '../shared/config';
import type { DuelResult, MatchInfo, Wallet } from '../shared/protocol';
import type { RematchState } from '../useStreetDuel';
import { fmt } from './WalletBar';

interface Props {
  result: DuelResult;
  match: MatchInfo | null;
  rematch: RematchState | null;
  wallet: Wallet | null;
  onRematch: () => void;
  onBack: () => void;
}

const REASON: Record<DuelResult['reason'], { win: string; lose: string }> = {
  finish: { win: 'First across the line.', lose: 'Beaten to the line.' },
  forfeit: { win: 'Your opponent quit.', lose: 'You quit the duel.' },
  disconnect: { win: 'Your opponent disconnected.', lose: 'You were disconnected too long.' },
  timeout: { win: 'You were ahead when time ran out.', lose: 'You were behind when time ran out.' },
};

const fmtTime = (ms: number) => {
  const s = ms / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
};

export function Results({ result, match, rematch, wallet, onRematch, onBack }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const district = match ? getDistrict(match.districtId) : undefined;
  const left = rematch ? Math.max(0, Math.ceil((rematch.expiresAt - now) / 1000)) : 0;
  const canAfford = !!wallet && !!district && wallet.tickets >= district.ticketCost && wallet.cash >= district.bet;
  const rematchOpen = !!rematch && !rematch.off && left > 0 && result.reason !== 'disconnect';
  const offText = rematch?.off === 'cant_afford'
    ? "Rematch off: someone can't cover the entry."
    : rematch?.off === 'declined' ? 'Your opponent left.' : 'Rematch window closed.';

  return (
    <div className={`sd-results ${result.youWon ? 'sd-won' : 'sd-lost'}`}
      style={{ ['--accent' as string]: district?.accent ?? '#ffb020' }}>
      <div className="sd-results-title">{result.youWon ? 'YOU WIN' : 'YOU LOSE'}</div>
      <div className="sd-muted">{result.youWon ? REASON[result.reason].win : REASON[result.reason].lose}</div>
      {result.raceMs != null && result.youWon && <div className="sd-time">{fmtTime(result.raceMs)}</div>}

      <div className="sd-rewards">
        <div className="sd-reward sd-reward-big">
          <small>{result.youWon ? 'POT WON' : 'CONSOLATION'}</small>
          <b>+💵 {fmt(result.cashDelta)}</b>
        </div>
        {result.ticketDelta > 0 && (
          <div className="sd-reward"><small>BONUS</small><b>+🎟️ {result.ticketDelta}</b></div>
        )}
        {result.xpDelta > 0 && <div className="sd-reward"><small>XP</small><b>+{result.xpDelta}</b></div>}
      </div>
      {!result.youWon && match && (
        <div className="sd-muted sd-small">You lost your 💵 {fmt(match.bet)} bet and 1 🎟️ entry.</div>
      )}

      <div className="sd-row sd-results-actions">
        {rematchOpen ? (
          <button className="sd-btn sd-btn-glow" disabled={rematch!.you || !canAfford} onClick={onRematch}>
            {!canAfford ? "Can't afford rematch"
              : rematch!.you ? `Waiting for opponent… ${left}s`
              : `Rematch · 🎟️ 1 + 💵 ${fmt(district?.bet ?? 0)} (${left}s)`}
          </button>
        ) : (
          <span className="sd-muted sd-small">{offText}</span>
        )}
        <button className="sd-btn" onClick={onBack}>Back to districts</button>
      </div>
      {rematchOpen && rematch!.opponent && !rematch!.you && (
        <div className="sd-banner sd-banner-ok sd-static">Your opponent wants a rematch!</div>
      )}
    </div>
  );
}
