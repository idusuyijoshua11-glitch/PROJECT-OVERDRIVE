// Street Duel rules and economy. Shared by the game client and the duel server.
// The server keeps a copy in server/street-duel/src/shared — run `npm run sync-shared`
// in server/street-duel after changing anything in this folder.
// Money values must also match the sd_districts / sd_settings tables in Supabase.
// Cash and level come from Overdrive's player_profiles table.

import type { TrackId } from './tracks';

export const DUEL_RULES = {
  laps: 2,
  vsScreenMs: 4000, // VS screen before the countdown
  countdownMs: 3000, // 3, 2, 1
  maxRaceMs: 4 * 60_000, // after this the leader wins (or refund if nobody moved)
  disconnectGraceMs: 10_000, // time to reconnect before it counts as a forfeit
  rematchWindowMs: 15_000,
  stateSendIntervalMs: 50, // client sends its car 20x a second
} as const;

export const ECONOMY = {
  ticketPriceCash: 200,
  dailyTicketTarget: 3,
  loserConsolation: 2,
  winnerTicketBonus: 1,
} as const;

export interface District {
  id: string;
  name: string;
  unlockLevel: number;
  bet: number;
  ticketCost: number;
  trackId: TrackId;
  tagline: string;
  accent: string; // UI colour
}

export const DISTRICTS: readonly District[] = [
  { id: 'back_alley', name: 'Back Alley', unlockLevel: 1, bet: 100, ticketCost: 1, trackId: 'alley',
    tagline: 'Where every legend starts.', accent: '#ffb020' },
  { id: 'harbor_docks', name: 'Harbor Docks', unlockLevel: 5, bet: 500, ticketCost: 1, trackId: 'docks',
    tagline: 'Containers, cranes and no brakes.', accent: '#2ec4ff' },
  { id: 'downtown', name: 'Downtown', unlockLevel: 10, bet: 1000, ticketCost: 1, trackId: 'downtown',
    tagline: 'Red lights are suggestions.', accent: '#ff4d6d' },
  { id: 'neon_highway', name: 'Neon Highway', unlockLevel: 20, bet: 5000, ticketCost: 1, trackId: 'neon',
    tagline: 'Fast money. Faster cars.', accent: '#b04dff' },
  { id: 'skyline_circuit', name: 'Skyline Circuit', unlockLevel: 30, bet: 10000, ticketCost: 1, trackId: 'skyline',
    tagline: 'Winner takes the city.', accent: '#39ff88' },
];

export function getDistrict(id: string): District | undefined {
  return DISTRICTS.find((d) => d.id === id);
}
