import { ECONOMY } from '../shared/config';
import type { Wallet } from '../shared/protocol';
import { fmt } from './WalletBar';

interface Props {
  wallet: Wallet | null;
  busy: boolean;
  onBuy: (qty: number) => Promise<boolean>;
  onClose: () => void;
}

const PACKS = [1, 5, 10];

export function TicketShop({ wallet, busy, onBuy, onClose }: Props) {
  const price = ECONOMY.ticketPriceCash;
  const have = wallet?.cash ?? 0;

  return (
    <div className="sd-modal-back" onClick={onClose}>
      <div className="sd-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Ticket shop">
        <div className="sd-modal-head">
          <h3>Ticket Shop</h3>
          <button className="sd-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="sd-muted">Every online race costs 1 ticket. Win a Street Duel and you get 1 back.</p>
        <div className="sd-packs">
          {PACKS.map((q) => {
            const cost = q * price;
            return (
              <button key={q} className="sd-pack" disabled={busy || have < cost} onClick={() => onBuy(q)}>
                <span className="sd-pack-qty">🎟️ ×{q}</span>
                <span className="sd-pack-cost">💵 {fmt(cost)}</span>
              </button>
            );
          })}
        </div>
        <p className="sd-muted sd-small">You have 💵 {fmt(have)} cash. Tickets are purchased using your shared Overdrive cash balance.</p>
      </div>
    </div>
  );
}
