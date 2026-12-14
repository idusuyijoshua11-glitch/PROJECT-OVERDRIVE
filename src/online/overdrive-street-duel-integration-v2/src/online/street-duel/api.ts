// Wallet calls that go straight to Supabase with the player's own login.
// Duel entry and payouts never happen here — only the duel server can do those.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Wallet } from './shared/protocol';

export interface ShopResult {
  ok: boolean;
  reason?: string;
  given?: number;
  wallet?: Wallet;
}

export async function fetchWallet(supabase: SupabaseClient): Promise<Wallet> {
  const { data, error } = await supabase.rpc('sd_get_my_wallet');
  if (error) throw error;
  return data as Wallet;
}

export async function claimDailyTickets(supabase: SupabaseClient): Promise<ShopResult> {
  const { data, error } = await supabase.rpc('sd_claim_daily_tickets');
  if (error) throw error;
  return data as ShopResult;
}

export async function buyTickets(
  supabase: SupabaseClient, qty: number,
): Promise<ShopResult> {
  const { data, error } = await supabase.rpc('sd_buy_tickets', { p_qty: qty });
  if (error) throw error;
  return data as ShopResult;
}

/** True if today's free tickets can still be claimed (UTC day, under 3 tickets). */
export function canClaimDaily(w: Wallet | null, target = 3): boolean {
  if (!w || w.tickets >= target) return false;
  const today = new Date().toISOString().slice(0, 10);
  return w.last_daily_claim !== today;
}

export const SHOP_REASON_TEXT: Record<string, string> = {
  already_claimed: "You've already claimed today's tickets.",
  enough_tickets: 'Free tickets are only for players with fewer than 3.',
  not_enough_cash: 'Not enough cash.',
  bad_quantity: 'Pick between 1 and 50 tickets.',
  no_profile: 'Your driver profile was not found. Sign in again.',
};
