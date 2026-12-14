import { DISTRICTS, DUEL_RULES, type District } from '../shared/config';
import type { Wallet } from '../shared/protocol';
import { fmt } from './WalletBar';

interface Props {
  wallet: Wallet | null;
  connected: boolean;
  onPick: (districtId: string) => void;
}

function blocker(d: District, w: Wallet | null): string | null {
  if (!w) return 'Loading…';
  if (w.level < d.unlockLevel) return `Unlocks at level ${d.unlockLevel}`;
  if (w.tickets < d.ticketCost) return 'Need a ticket';
  if (w.cash < d.bet) return `Need ${fmt(d.bet)} cash`;
  return null;
}

export function DistrictSelect({ wallet, connected, onPick }: Props) {
  return (
    <div className="sd-districts">
      {DISTRICTS.map((d) => {
        const locked = !!wallet && wallet.level < d.unlockLevel;
        const block = blocker(d, wallet) ?? (connected ? null : 'Connecting…');
        return (
          <button
            key={d.id}
            className={`sd-district${locked ? ' sd-locked' : ''}`}
            style={{ ['--accent' as string]: d.accent }}
            disabled={!!block}
            onClick={() => onPick(d.id)}
          >
            <div className="sd-district-top">
              <span className="sd-district-name">{d.name}</span>
              <span className="sd-district-level">{locked ? '🔒 ' : ''}LV {d.unlockLevel}+</span>
            </div>
            <div className="sd-district-tag">{d.tagline}</div>
            <div className="sd-district-stakes">
              <div><small>ENTRY</small><b>🎟️ {d.ticketCost}</b></div>
              <div><small>YOUR BET</small><b>💵 {fmt(d.bet)}</b></div>
              <div className="sd-win"><small>WINNER TAKES</small><b>💵 {fmt(d.bet * 2)}</b></div>
            </div>
            <div className="sd-district-foot">{block ?? `${DUEL_RULES.laps} LAPS · 1v1 · TAP TO RACE`}</div>
          </button>
        );
      })}
    </div>
  );
}
