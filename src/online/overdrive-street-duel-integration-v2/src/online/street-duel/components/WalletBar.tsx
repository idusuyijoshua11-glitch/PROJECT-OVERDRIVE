import type { Wallet } from '../shared/protocol';
import { canClaimDaily } from '../api';

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

interface Props {
  wallet: Wallet | null;
  shopAvailable: boolean;
  busy: boolean;
  onClaimDaily: () => void;
  onOpenShop: () => void;
}

export function WalletBar({ wallet, shopAvailable, busy, onClaimDaily, onOpenShop }: Props) {
  return (
    <div className="sd-wallet">
      <div className="sd-level">
        <span className="sd-level-badge">LV {wallet?.level ?? '–'}</span>
      </div>
      <div className="sd-balances">
        <span className="sd-balance" title="Cash">💵 {wallet ? fmt(wallet.cash) : '–'}</span>
        <span className="sd-balance" title="Tickets">🎟️ {wallet ? fmt(wallet.tickets) : '–'}</span>
      </div>
      {shopAvailable && (
        <div className="sd-wallet-actions">
          {canClaimDaily(wallet) && (
            <button className="sd-btn sd-btn-small sd-btn-glow" disabled={busy} onClick={onClaimDaily}>
              Free daily tickets
            </button>
          )}
          <button className="sd-btn sd-btn-small" onClick={onOpenShop}>+ Tickets</button>
        </div>
      )}
    </div>
  );
}
