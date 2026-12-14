// STREET DUEL — 1v1 online, 2 laps, both players bet the district's fixed amount,
// winner takes the pot + 1 ticket, loser gets 2 cash.
//
// Usage:
//   <StreetDuel supabase={supabase} serverUrl={import.meta.env.VITE_DUEL_SERVER_URL} onExit={...} />

import { useState, type ComponentType } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getDistrict } from './shared/config';
import { useStreetDuel } from './useStreetDuel';
import { WalletBar, fmt } from './components/WalletBar';
import { DistrictSelect } from './components/DistrictSelect';
import { TicketShop } from './components/TicketShop';
import { MatchView } from './components/MatchView';
import { Results } from './components/Results';
import type { DuelRaceProps } from './race/DuelRace';
import type { Wallet } from './shared/protocol';
import './street-duel.css';

export interface StreetDuelProps {
  serverUrl: string;
  supabase?: SupabaseClient;
  /** Only for local testing without Supabase, e.g. () => Promise.resolve('dev:ace'). */
  getToken?: () => Promise<string | null>;
  onExit?: () => void;
  /** Called when cash/tickets change (entry taken, pot won, tickets bought). */
  onWalletChange?: (w: Wallet) => void;
  /** Use your own driving engine instead of the built-in racer. */
  RaceComponent?: ComponentType<DuelRaceProps>;
}

export function StreetDuel({ serverUrl, supabase, getToken, onExit, onWalletChange, RaceComponent }: StreetDuelProps) {
  const duel = useStreetDuel({ serverUrl, supabase, getToken, onWalletChange });
  const [shopOpen, setShopOpen] = useState(false);
  const searchingDistrict = duel.searching ? getDistrict(duel.searching.districtId) : undefined;

  if (duel.phase === 'match' && duel.match) {
    return (
      <div className="sd-root sd-root-full">
        <MatchView
          match={duel.match}
          opponentRef={duel.opponentRef}
          opponentAwayUntil={duel.opponentAwayUntil}
          onState={duel.sendState}
          onQuit={duel.quit}
          RaceComponent={RaceComponent}
        />
        {!duel.connected && <div className="sd-banner sd-banner-top">Connection lost. Reconnecting…</div>}
      </div>
    );
  }

  return (
    <div className="sd-root">
      <header className="sd-header">
        {onExit && <button className="sd-btn sd-btn-ghost sd-back" onClick={onExit}>←</button>}
        <div className="sd-title">
          <span className="sd-title-main">STREET DUEL</span>
          <span className="sd-title-sub">1v1 · 2 LAPS · WINNER TAKES ALL</span>
        </div>
        <span className={`sd-net ${duel.connected ? 'on' : ''}`} title={duel.connected ? 'Online' : 'Offline'} />
      </header>

      <WalletBar
        wallet={duel.wallet}
        shopAvailable={duel.shopAvailable}
        busy={duel.busy}
        onClaimDaily={duel.claimDaily}
        onOpenShop={() => setShopOpen(true)}
      />

      {duel.notice && (
        <div className="sd-notice" onClick={duel.dismissNotice} role="status">
          {duel.notice} <span className="sd-x">✕</span>
        </div>
      )}

      {duel.phase === 'results' && duel.result ? (
        <Results
          result={duel.result}
          match={duel.match}
          rematch={duel.rematch}
          wallet={duel.wallet}
          onRematch={duel.requestRematch}
          onBack={duel.backToLobby}
        />
      ) : duel.phase === 'searching' && searchingDistrict ? (
        <div className="sd-searching" style={{ ['--accent' as string]: searchingDistrict.accent }}>
          <div className="sd-radar"><span /></div>
          <div className="sd-searching-title">Finding an opponent…</div>
          <div className="sd-muted">
            {searchingDistrict.name} · bet 💵 {fmt(searchingDistrict.bet)} · winner takes 💵 {fmt(searchingDistrict.bet * 2)}
          </div>
          <div className="sd-muted sd-small">
            {duel.searching!.players > 1 ? `${duel.searching!.players} drivers searching` : 'You are first in line'}
            {' · '}nothing is charged until you're matched
          </div>
          <button className="sd-btn" onClick={duel.cancelSearch}>Cancel</button>
        </div>
      ) : duel.phase === 'connecting' ? (
        <div className="sd-searching"><div className="sd-muted">Connecting to the streets…</div></div>
      ) : (
        <>
          <div className="sd-section-title">Pick your district</div>
          <DistrictSelect wallet={duel.wallet} connected={duel.connected} onPick={duel.search} />
          <div className="sd-rules sd-muted sd-small">
            Each duel costs 🎟️ 1 ticket and the district's bet. Winner takes the pot plus 1 ticket. Loser gets 💵 2.
            Quitting or staying disconnected for 10 seconds counts as a loss.
          </div>
        </>
      )}

      {shopOpen && (
        <TicketShop wallet={duel.wallet} busy={duel.busy} onBuy={duel.buy} onClose={() => setShopOpen(false)} />
      )}
    </div>
  );
}

export default StreetDuel;
