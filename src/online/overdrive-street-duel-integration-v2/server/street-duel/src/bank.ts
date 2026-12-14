// The "bank" moves tickets and cash. SupabaseBank calls the database
// functions from the migration (cash + level live in player_profiles);
// MemoryBank copies their rules for local testing.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ECONOMY, getDistrict } from './shared/config.js';
import type { Wallet } from './shared/protocol.js';

export type StartResult =
  | { ok: true; pot: number; bet: number }
  | { ok: false; reason: string; userId?: string };

export interface SettleResult {
  ok: boolean;
  reason?: string;
  pot?: number;
  winner?: { user_id: string; cash_delta: number; ticket_delta: number; xp_delta: number; wallet: Wallet };
  loser?: { user_id: string; cash_delta: number; ticket_delta: number; xp_delta: number; wallet: Wallet };
}

export interface Bank {
  getWallet(userId: string): Promise<Wallet>;
  startDuel(matchId: string, districtId: string, p1: string, p2: string): Promise<StartResult>;
  settleDuel(matchId: string, winnerId: string, reason: string): Promise<SettleResult>;
  cancelDuel(matchId: string, reason: string): Promise<{ ok: boolean; reason?: string }>;
  cancelStaleDuels(): Promise<number>;
}

export class NoProfileError extends Error {
  constructor(userId: string) {
    super(`no player_profiles row for ${userId}`);
  }
}

/** Postgres numeric columns can arrive as strings; make every amount a number. */
function normalizeWallet(w: Wallet): Wallet {
  return {
    ...w,
    cash: Number(w.cash ?? 0),
    tickets: Number(w.tickets ?? 0),
    level: Number(w.level ?? 1),
  };
}

// ---------------------------------------------------------------- Supabase
export class SupabaseBank implements Bank {
  private db: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data as T;
  }

  async getWallet(userId: string): Promise<Wallet> {
    const w = await this.rpc<Wallet | null>('sd_wallet_for', { p_user: userId });
    if (!w) throw new NoProfileError(userId);
    return normalizeWallet(w);
  }

  async startDuel(matchId: string, districtId: string, p1: string, p2: string): Promise<StartResult> {
    const r = await this.rpc<{ ok: boolean; reason?: string; user_id?: string; pot?: number; bet?: number }>(
      'sd_start_duel', { p_match_id: matchId, p_district: districtId, p_player1: p1, p_player2: p2 });
    return r.ok
      ? { ok: true, pot: Number(r.pot), bet: Number(r.bet) }
      : { ok: false, reason: r.reason ?? 'unknown', userId: r.user_id };
  }

  async settleDuel(matchId: string, winnerId: string, reason: string): Promise<SettleResult> {
    const r = await this.rpc<SettleResult>('sd_settle_duel', { p_match_id: matchId, p_winner: winnerId, p_reason: reason });
    if (r.winner) r.winner.wallet = normalizeWallet(r.winner.wallet);
    if (r.loser) r.loser.wallet = normalizeWallet(r.loser.wallet);
    return r;
  }

  cancelDuel(matchId: string, reason: string) {
    return this.rpc<{ ok: boolean; reason?: string }>('sd_cancel_duel', { p_match_id: matchId, p_reason: reason });
  }

  cancelStaleDuels() {
    return this.rpc<number>('sd_cancel_stale_duels', {});
  }
}

// ------------------------------------------------------------------ Memory
interface MemMatch { p1: string; p2: string; bet: number; tickets: number; status: 'active' | 'settled' | 'cancelled'; at: number }

export class MemoryBank implements Bank {
  wallets = new Map<string, Wallet>();
  matches = new Map<string, MemMatch>();

  private w(userId: string, name?: string): Wallet {
    let w = this.wallets.get(userId);
    if (!w) {
      w = { user_id: userId, display_name: name ?? userId, cash: 1000, tickets: 3, level: 1, last_daily_claim: null };
      this.wallets.set(userId, w);
    }
    return w;
  }

  async getWallet(userId: string, name?: string) {
    return { ...this.w(userId, name) };
  }

  async startDuel(matchId: string, districtId: string, p1: string, p2: string): Promise<StartResult> {
    const d = getDistrict(districtId);
    if (!d) return { ok: false, reason: 'unknown_district' };
    if (p1 === p2) return { ok: false, reason: 'same_player' };
    for (const id of [p1, p2]) {
      const w = this.w(id);
      if (w.level < d.unlockLevel) return { ok: false, reason: 'level_too_low', userId: id };
      if (w.tickets < d.ticketCost) return { ok: false, reason: 'not_enough_tickets', userId: id };
      if (w.cash < d.bet) return { ok: false, reason: 'not_enough_cash', userId: id };
    }
    for (const id of [p1, p2]) {
      const w = this.w(id);
      w.cash -= d.bet;
      w.tickets -= d.ticketCost;
    }
    this.matches.set(matchId, { p1, p2, bet: d.bet, tickets: d.ticketCost, status: 'active', at: Date.now() });
    return { ok: true, pot: d.bet * 2, bet: d.bet };
  }

  async settleDuel(matchId: string, winnerId: string): Promise<SettleResult> {
    const m = this.matches.get(matchId);
    if (!m) return { ok: false, reason: 'unknown_match' };
    if (m.status !== 'active') return { ok: false, reason: `already_${m.status}` };
    if (winnerId !== m.p1 && winnerId !== m.p2) return { ok: false, reason: 'winner_not_in_match' };
    const loserId = winnerId === m.p1 ? m.p2 : m.p1;
    const ww = this.w(winnerId);
    const lw = this.w(loserId);
    ww.cash += m.bet * 2;
    ww.tickets += ECONOMY.winnerTicketBonus;
    lw.cash += ECONOMY.loserConsolation;
    m.status = 'settled';
    return {
      ok: true, pot: m.bet * 2,
      winner: { user_id: winnerId, cash_delta: m.bet * 2, ticket_delta: ECONOMY.winnerTicketBonus, xp_delta: 0, wallet: { ...this.w(winnerId) } },
      loser: { user_id: loserId, cash_delta: ECONOMY.loserConsolation, ticket_delta: 0, xp_delta: 0, wallet: { ...this.w(loserId) } },
    };
  }

  async cancelDuel(matchId: string) {
    const m = this.matches.get(matchId);
    if (!m) return { ok: false, reason: 'unknown_match' };
    if (m.status !== 'active') return { ok: false, reason: `already_${m.status}` };
    for (const id of [m.p1, m.p2]) {
      const w = this.w(id);
      w.cash += m.bet;
      w.tickets += m.tickets;
    }
    m.status = 'cancelled';
    return { ok: true };
  }

  async cancelStaleDuels() {
    let n = 0;
    for (const [id, m] of this.matches) {
      if (m.status === 'active' && Date.now() - m.at > 15 * 60_000) {
        await this.cancelDuel(id);
        n++;
      }
    }
    return n;
  }
}
