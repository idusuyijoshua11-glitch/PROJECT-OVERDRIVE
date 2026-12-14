// Messages between the game and the duel server (Socket.io events).

/** Cash + level come from player_profiles; tickets use the existing player_wallets row. */
export interface Wallet {
  user_id: string;
  display_name: string | null;
  cash: number;
  tickets: number;
  level: number;
  last_daily_claim: string | null;
}

export interface DuelPlayer {
  userId: string;
  name: string;
  level: number;
  slot: 0 | 1; // 0 = left lane, 1 = right lane
}

/** A car's state, sent ~20x a second. `total` is laps done + fraction of current lap. */
export interface CarState {
  x: number;
  y: number;
  angle: number;
  speed: number;
  total: number;
}

export interface MatchInfo {
  matchId: string;
  districtId: string;
  bet: number;
  pot: number;
  you: DuelPlayer;
  opponent: DuelPlayer;
  /** ms from now until GO (VS screen + 3-2-1 countdown). Negative if already racing. */
  msUntilGo: number;
  resumed?: boolean;
  /** On reconnect: where the server last saw your car, so you continue from there. */
  yourState?: CarState;
}

export type ResultReason = 'finish' | 'forfeit' | 'disconnect' | 'timeout';

export interface DuelResult {
  matchId: string;
  youWon: boolean;
  reason: ResultReason;
  pot: number;
  cashDelta: number;
  ticketDelta: number;
  xpDelta: number;
  raceMs: number | null;
  wallet: Wallet;
}

export type ErrorCode =
  | 'not_enough_tickets'
  | 'not_enough_cash'
  | 'level_too_low'
  | 'unknown_district'
  | 'no_profile'
  | 'already_busy'
  | 'server_error';

export interface Ack {
  ok: boolean;
  error?: ErrorCode;
  message?: string;
}

export interface ClientToServer {
  'queue:join': (p: { districtId: string }, ack: (a: Ack) => void) => void;
  'queue:leave': () => void;
  'race:state': (s: CarState) => void;
  'duel:quit': () => void;
  'duel:rematch': () => void;
  'duel:leave': () => void;
  'wallet:get': (ack: (w: Wallet | null) => void) => void;
}

export interface ServerToClient {
  wallet: (w: Wallet) => void;
  'queue:waiting': (p: { districtId: string; playersSearching: number }) => void;
  'match:found': (m: MatchInfo) => void;
  'race:opponent': (s: CarState) => void;
  'match:opponentDisconnected': (p: { graceMs: number }) => void;
  'match:opponentReconnected': () => void;
  'match:result': (r: DuelResult) => void;
  'match:cancelled': (p: { reason: string; refunded: boolean; wallet: Wallet | null }) => void;
  'rematch:status': (p: { you: boolean; opponent: boolean; expiresInMs: number }) => void;
  'rematch:off': (p: { reason: 'declined' | 'expired' | 'cant_afford' }) => void;
  'error:message': (p: Ack) => void;
}
