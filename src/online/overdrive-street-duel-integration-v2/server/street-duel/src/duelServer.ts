// Street Duel game logic: matchmaking, the race, forfeits, payouts, rematches.

import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { NoProfileError, type Bank } from './bank.js';
import type { Authenticator, Identity } from './auth.js';
import { DISTRICTS, DUEL_RULES, getDistrict, type District } from './shared/config.js';
import { CAR_PHYSICS, getTrack, locateOnTrack, minLapMs } from './shared/tracks.js';
import type {
  Ack, CarState, ClientToServer, DuelPlayer, DuelResult, ErrorCode, MatchInfo, ResultReason, ServerToClient, Wallet,
} from './shared/protocol.js';

export type DuelSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, { identity: Identity }>;
export type DuelIO = Server<ClientToServer, ServerToClient, Record<string, never>, { identity: Identity }>;

export interface DuelServerOptions {
  /** Shrink timers in tests. */
  timeScale?: number;
  log?: (...args: unknown[]) => void;
}

interface Seat {
  id: Identity;
  level: number;
  slot: 0 | 1;
  socket: DuelSocket | null;
  accepted: number; // laps the server accepts (anti-cheat capped)
  lastState: CarState | null;
  lastStateAt: number;
  // Server-side tracking: progress comes from positions, not from the client's word.
  trackIdx: number;
  frac: number;
  unwrapped: number; // laps driven, measured by the server
  pos: { x: number; y: number } | null;
  budget: number; // px the car may still move (refills at top speed)
  strikes: number;
  graceTimer: NodeJS.Timeout | null;
  wantsRematch: boolean;
}

interface Match {
  id: string;
  district: District;
  bet: number;
  pot: number;
  seats: [Seat, Seat];
  goAt: number; // server time the race starts
  phase: 'pre' | 'racing' | 'settling' | 'done';
  timers: NodeJS.Timeout[];
  rematchUntil: number;
}

const ERROR_TEXT: Record<ErrorCode, string> = {
  not_enough_tickets: 'You need a ticket to enter.',
  not_enough_cash: "You don't have enough cash for this district's bet.",
  level_too_low: 'Your level is too low for this district.',
  unknown_district: 'That district does not exist.',
  no_profile: 'Your driver profile was not found. Sign in again.',
  already_busy: 'You are already searching or in a duel.',
  server_error: 'Something went wrong on the server. Try again.',
};
const fail = (error: ErrorCode): Ack => ({ ok: false, error, message: ERROR_TEXT[error] });

export function createDuelServer(io: DuelIO, bank: Bank, authenticate: Authenticator, opts: DuelServerOptions = {}) {
  const scale = opts.timeScale ?? 1;
  const log = opts.log ?? ((...a: unknown[]) => console.log('[duel]', ...a));
  const ms = (v: number) => v * scale;

  const sockets = new Map<string, DuelSocket>(); // userId -> current socket
  const queues = new Map<string, Array<{ id: Identity; level: number; since: number }>>();
  const matchOf = new Map<string, Match>(); // userId -> match (until they leave results)
  for (const d of DISTRICTS) queues.set(d.id, []);

  // ------------------------------------------------------------ helpers
  const queuedIn = (userId: string) =>
    [...queues.entries()].find(([, q]) => q.some((e) => e.id.userId === userId))?.[0];

  function removeFromQueues(userId: string) {
    for (const [districtId, q] of queues) {
      const i = q.findIndex((e) => e.id.userId === userId);
      if (i >= 0) {
        q.splice(i, 1);
        broadcastQueue(districtId);
      }
    }
  }

  function broadcastQueue(districtId: string) {
    const q = queues.get(districtId) ?? [];
    for (const e of q) sockets.get(e.id.userId)?.emit('queue:waiting', { districtId, playersSearching: q.length });
  }

  const other = (m: Match, s: Seat) => (m.seats[0] === s ? m.seats[1] : m.seats[0]);
  const seatOf = (m: Match, userId: string) => m.seats.find((s) => s.id.userId === userId)!;
  const publicPlayer = (s: Seat): DuelPlayer => ({ userId: s.id.userId, name: s.id.name, level: s.level, slot: s.slot });

  function matchInfoFor(m: Match, s: Seat, resumed = false): MatchInfo {
    return {
      matchId: m.id, districtId: m.district.id, bet: m.bet, pot: m.pot,
      you: publicPlayer(s), opponent: publicPlayer(other(m, s)),
      msUntilGo: m.goAt - Date.now(), resumed,
      yourState: resumed && s.lastState ? s.lastState : undefined,
    };
  }

  function clearMatchTimers(m: Match) {
    m.timers.forEach(clearTimeout);
    m.timers = [];
    for (const s of m.seats) {
      if (s.graceTimer) clearTimeout(s.graceTimer);
      s.graceTimer = null;
    }
  }

  function release(m: Match) {
    for (const s of m.seats) if (matchOf.get(s.id.userId) === m) matchOf.delete(s.id.userId);
  }

  async function pushWallet(userId: string) {
    try {
      const w = await bank.getWallet(userId);
      sockets.get(userId)?.emit('wallet', w);
      return w;
    } catch (e) {
      log('wallet error', e);
      return null;
    }
  }

  // ------------------------------------------------------- matchmaking
  async function tryPair(districtId: string) {
    const q = queues.get(districtId)!;
    while (q.length >= 2) {
      const a = q.shift()!;
      const b = q.shift()!;
      broadcastQueue(districtId);
      const result = await startMatch(districtId, a, b);
      if (result === 'ok') continue;
      // One player couldn't pay; put the other back at the front of the queue.
      const keep = result === a.id.userId ? b : a;
      if (sockets.has(keep.id.userId) && !matchOf.has(keep.id.userId)) q.unshift(keep);
      broadcastQueue(districtId);
    }
  }

  /** Returns 'ok', or the userId who couldn't enter. */
  async function startMatch(
    districtId: string,
    a: { id: Identity; level: number },
    b: { id: Identity; level: number },
  ): Promise<'ok' | string> {
    const district = getDistrict(districtId)!;
    const matchId = randomUUID();
    let r;
    try {
      r = await bank.startDuel(matchId, districtId, a.id.userId, b.id.userId);
    } catch (e) {
      log('startDuel error', e);
      for (const p of [a, b]) sockets.get(p.id.userId)?.emit('error:message', fail('server_error'));
      return 'ok'; // neither was charged; drop both from the queue
    }
    if (!r.ok) {
      const loser = r.userId ?? a.id.userId;
      const code = (['not_enough_tickets', 'not_enough_cash', 'level_too_low', 'no_profile'] as const)
        .find((c) => c === r.reason) ?? 'server_error';
      sockets.get(loser)?.emit('error:message', fail(code));
      void pushWallet(loser);
      return loser;
    }

    const seat = (p: { id: Identity; level: number }, slot: 0 | 1): Seat => ({
      id: p.id, level: p.level, slot, socket: sockets.get(p.id.userId) ?? null,
      accepted: 0, lastState: null, lastStateAt: 0, graceTimer: null, wantsRematch: false,
      trackIdx: 0, frac: 0, unwrapped: 0, pos: null, budget: 0, strikes: 0,
    });
    const m: Match = {
      id: matchId, district, bet: r.bet, pot: r.pot,
      seats: [seat(a, 0), seat(b, 1)],
      goAt: Date.now() + ms(DUEL_RULES.vsScreenMs + DUEL_RULES.countdownMs),
      phase: 'pre', timers: [], rematchUntil: 0,
    };
    for (const s of m.seats) {
      matchOf.set(s.id.userId, m);
      s.socket?.join(roomOf(m));
      s.socket?.emit('match:found', matchInfoFor(m, s));
      if (!s.socket) startGrace(m, s); // vanished while we were charging them
      void pushWallet(s.id.userId);
    }
    log(`match ${m.id} ${district.id}: ${a.id.name} vs ${b.id.name} (pot ${m.pot})`);

    m.timers.push(setTimeout(() => {
      if (m.phase === 'pre') m.phase = 'racing';
    }, Math.max(0, m.goAt - Date.now())));
    m.timers.push(setTimeout(() => onTimeout(m), m.goAt - Date.now() + ms(DUEL_RULES.maxRaceMs)));
    return 'ok';
  }

  const roomOf = (m: Match) => `duel:${m.id}`;

  // --------------------------------------------------------------- race
  function onCarState(m: Match, s: Seat, st: CarState) {
    if (m.phase === 'settling' || m.phase === 'done') return;
    const now = Date.now();
    if (now < m.goAt) {
      // Before GO: show the car on the grid but accept no progress.
      if ([st.x, st.y, st.angle].every(Number.isFinite)) {
        other(m, s).socket?.emit('race:opponent', { ...st, speed: 0, total: 0 });
      }
      return;
    }
    m.phase = 'racing';
    if (now - s.lastStateAt < 25) return; // flood guard
    if (![st.x, st.y, st.angle, st.speed].every(Number.isFinite)) return;
    const prevAt = s.lastStateAt || m.goAt;
    s.lastStateAt = now;

    const track = getTrack(m.district.trackId);
    const dtGame = Math.max(0, (now - Math.max(prevAt, m.goAt)) / scale) / 1000;
    const here = { x: st.x, y: st.y };

    if (!s.pos) {
      // First packet after GO: must be near the start line.
      const loc = locateOnTrack(track, here, 0, 12);
      if (loc.offset > track.width) { s.strikes++; return; }
      s.pos = here;
      s.trackIdx = loc.index;
      s.frac = loc.fraction > 0.5 ? loc.fraction - 1 : loc.fraction; // just behind the line counts as 0
      s.unwrapped = Math.max(0, s.frac);
      s.budget = 0;
    } else {
      // Movement budget: a car can't move faster than top speed (+20%, 1s burst for lag).
      const loc0 = locateOnTrack(track, s.pos, s.trackIdx);
      const onRoad = loc0.offset <= track.width / 2 + 25;
      const refill = CAR_PHYSICS.MAX_SPEED * 1.2 * (onRoad ? 1 : CAR_PHYSICS.OFFROAD_MAX * 1.5);
      s.budget = Math.min(s.budget + refill * dtGame, CAR_PHYSICS.MAX_SPEED * 1.2);
      const moved = Math.hypot(here.x - s.pos.x, here.y - s.pos.y);
      if (moved > s.budget + 30) {
        s.strikes++;
        if (s.strikes % 20 === 1) log(`rejected jump by ${s.id.name}: ${moved.toFixed(0)}px (strike ${s.strikes})`);
        return; // ignore the jump; keep last good position
      }
      s.budget = Math.max(0, s.budget - moved);
      const loc = locateOnTrack(track, here, s.trackIdx, 60);
      let d = loc.fraction - s.frac;
      if (d > 0.5) d -= 1;
      if (d < -0.5) d += 1;
      s.unwrapped += d;
      s.frac = loc.fraction;
      s.trackIdx = loc.index;
      s.pos = here;
    }

    // Second net: never further than a perfect-lap pace allows.
    const elapsed = (now - m.goAt) / scale;
    const cap = elapsed / (minLapMs(m.district.trackId) * 0.9) + 0.05;
    const accepted = Math.max(0, Math.min(s.unwrapped, cap));
    s.accepted = accepted;
    s.lastState = { x: st.x, y: st.y, angle: st.angle, speed: st.speed, total: accepted };
    other(m, s).socket?.emit('race:opponent', s.lastState);

    if (accepted >= DUEL_RULES.laps) void finish(m, s, 'finish');
  }

  function onTimeout(m: Match) {
    if (m.phase === 'settling' || m.phase === 'done') return;
    const [a, b] = m.seats;
    if (Math.abs(a.accepted - b.accepted) < 0.01) void cancel(m, 'timeout_draw');
    else void finish(m, a.accepted > b.accepted ? a : b, 'timeout');
  }

  async function finish(m: Match, winner: Seat, reason: ResultReason) {
    if (m.phase === 'settling' || m.phase === 'done') return;
    m.phase = 'settling';
    clearMatchTimers(m);
    const raceMs = reason === 'finish' ? Math.round((Date.now() - m.goAt) / scale) : null;

    let r = null;
    for (let attempt = 0; attempt < 3 && !r?.ok; attempt++) {
      try {
        r = await bank.settleDuel(m.id, winner.id.userId, reason);
        if (!r.ok) break; // already settled/cancelled — don't retry
      } catch (e) {
        log('settle error', e);
        await new Promise((res) => setTimeout(res, 300 * (attempt + 1)));
      }
    }
    if (!r?.ok || !r.winner || !r.loser) {
      log(`settle failed for ${m.id}`, r);
      m.phase = 'pre'; // let cancel run
      await cancel(m, 'settle_failed');
      return;
    }

    m.phase = 'done';
    m.rematchUntil = Date.now() + ms(DUEL_RULES.rematchWindowMs);
    const loser = other(m, winner);
    const send = (s: Seat, part: NonNullable<typeof r.winner>, won: boolean) => {
      const res: DuelResult = {
        matchId: m.id, youWon: won, reason, pot: m.pot,
        cashDelta: part.cash_delta, ticketDelta: part.ticket_delta, xpDelta: part.xp_delta,
        raceMs, wallet: part.wallet,
      };
      s.socket?.emit('match:result', res);
      s.socket?.emit('wallet', res.wallet);
      if (!s.socket) matchOf.delete(s.id.userId); // gone; no rematch for them
    };
    send(winner, r.winner, true);
    send(loser, r.loser, false);
    log(`match ${m.id} won by ${winner.id.name} (${reason})`);

    m.timers.push(setTimeout(() => endRematch(m, 'expired'), ms(DUEL_RULES.rematchWindowMs)));
  }

  async function cancel(m: Match, reason: string) {
    if (m.phase === 'done') return;
    m.phase = 'done';
    clearMatchTimers(m);
    let refunded = false;
    try {
      refunded = (await bank.cancelDuel(m.id, reason)).ok;
    } catch (e) {
      log('cancel error (stale-duel cleanup will refund later)', e);
    }
    for (const s of m.seats) {
      const wallet = await pushWallet(s.id.userId);
      s.socket?.emit('match:cancelled', { reason, refunded, wallet });
    }
    release(m);
    log(`match ${m.id} cancelled (${reason}), refunded=${refunded}`);
  }

  // ---------------------------------------------------------- forfeits
  function startGrace(m: Match, s: Seat) {
    if (m.phase === 'settling' || m.phase === 'done' || s.graceTimer) return;
    other(m, s).socket?.emit('match:opponentDisconnected', { graceMs: ms(DUEL_RULES.disconnectGraceMs) });
    s.graceTimer = setTimeout(() => {
      s.graceTimer = null;
      if (s.socket) return;
      const opp = other(m, s);
      if (!opp.socket) void cancel(m, 'both_disconnected');
      else void finish(m, opp, 'disconnect');
    }, ms(DUEL_RULES.disconnectGraceMs));
  }

  // ----------------------------------------------------------- rematch
  function endRematch(m: Match, reason: 'declined' | 'expired' | 'cant_afford') {
    if (!m.seats.some((s) => matchOf.get(s.id.userId) === m)) return;
    for (const s of m.seats) if (matchOf.get(s.id.userId) === m) s.socket?.emit('rematch:off', { reason });
    clearMatchTimers(m);
    release(m);
  }

  async function onRematch(m: Match, s: Seat) {
    if (m.phase !== 'done' || Date.now() > m.rematchUntil) return;
    s.wantsRematch = true;
    const opp = other(m, s);
    for (const x of m.seats) {
      x.socket?.emit('rematch:status', {
        you: x.wantsRematch, opponent: other(m, x).wantsRematch, expiresInMs: m.rematchUntil - Date.now(),
      });
    }
    if (!opp.wantsRematch || !opp.socket || !s.socket) return;
    clearMatchTimers(m);
    release(m);
    const [a, b] = m.seats;
    let result: string = 'cant_afford';
    try {
      const [la, lb] = await Promise.all([a, b].map(async (x) => (await bank.getWallet(x.id.userId)).level));
      result = await startMatch(m.district.id, { id: a.id, level: la }, { id: b.id, level: lb });
    } catch (e) {
      log('rematch error', e);
    }
    if (result !== 'ok') {
      for (const x of m.seats) x.socket?.emit('rematch:off', { reason: 'cant_afford' });
    }
  }

  // -------------------------------------------------------- connections
  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: string })?.token ?? '';
      const identity = await authenticate(token);
      if (!identity) return next(new Error('unauthorized'));
      socket.data.identity = identity;
      next();
    } catch (e) {
      log('auth error', e);
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: DuelSocket) => {
    const me = socket.data.identity;
    const prev = sockets.get(me.userId);
    sockets.set(me.userId, socket);
    if (prev && prev.id !== socket.id) prev.disconnect(true); // newest tab wins

    void pushWallet(me.userId);

    // Reconnected into a running duel?
    const live = matchOf.get(me.userId);
    if (live) {
      const s = seatOf(live, me.userId);
      s.socket = socket;
      socket.join(roomOf(live));
      if (live.phase === 'pre' || live.phase === 'racing') {
        if (s.graceTimer) {
          clearTimeout(s.graceTimer);
          s.graceTimer = null;
        }
        socket.emit('match:found', matchInfoFor(live, s, true));
        other(live, s).socket?.emit('match:opponentReconnected');
      }
    }

    socket.on('wallet:get', async (ack) => {
      if (typeof ack === 'function') ack(await pushWallet(me.userId));
    });

    socket.on('queue:join', async (p, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const district = getDistrict(p?.districtId);
      if (!district) return reply(fail('unknown_district'));

      // Leaving the results screen for a new search ends any rematch offer.
      const m = matchOf.get(me.userId);
      if (m?.phase === 'done') endRematch(m, 'declined');
      if (matchOf.has(me.userId) || queuedIn(me.userId)) return reply(fail('already_busy'));

      let wallet: Wallet;
      try {
        wallet = await bank.getWallet(me.userId);
      } catch (e) {
        if (e instanceof NoProfileError) return reply(fail('no_profile'));
        log('wallet error', e);
        return reply(fail('server_error'));
      }
      socket.emit('wallet', wallet);
      if (wallet.level < district.unlockLevel) return reply(fail('level_too_low'));
      if (wallet.tickets < district.ticketCost) return reply(fail('not_enough_tickets'));
      if (wallet.cash < district.bet) return reply(fail('not_enough_cash'));
      if (sockets.get(me.userId) !== socket) return; // replaced while we waited
      if (matchOf.has(me.userId) || queuedIn(me.userId)) return reply(fail('already_busy'));

      queues.get(district.id)!.push({ id: me, level: wallet.level, since: Date.now() });
      reply({ ok: true });
      broadcastQueue(district.id);
      void tryPair(district.id);
    });

    socket.on('queue:leave', () => removeFromQueues(me.userId));

    socket.on('race:state', (st) => {
      const m = matchOf.get(me.userId);
      if (!m || !st || typeof st !== 'object') return;
      const s = seatOf(m, me.userId);
      if (s.socket !== socket) return;
      onCarState(m, s, st);
    });

    socket.on('duel:quit', () => {
      const m = matchOf.get(me.userId);
      if (!m || m.phase === 'settling' || m.phase === 'done') return;
      void finish(m, other(m, seatOf(m, me.userId)), 'forfeit');
    });

    socket.on('duel:rematch', () => {
      const m = matchOf.get(me.userId);
      if (m) void onRematch(m, seatOf(m, me.userId));
    });

    socket.on('duel:leave', () => {
      const m = matchOf.get(me.userId);
      if (m?.phase === 'done') endRematch(m, 'declined');
    });

    socket.on('disconnect', () => {
      if (sockets.get(me.userId) !== socket) return; // an older tab
      sockets.delete(me.userId);
      removeFromQueues(me.userId);
      const m = matchOf.get(me.userId);
      if (!m) return;
      const s = seatOf(m, me.userId);
      s.socket = null;
      if (m.phase === 'done') endRematch(m, 'declined');
      else startGrace(m, s);
    });
  });

  // Refund anything left hanging from a previous crash, then every 5 minutes.
  const sweep = async () => {
    try {
      const n = await bank.cancelStaleDuels();
      if (n) log(`refunded ${n} stale duel(s)`);
    } catch (e) {
      log('stale sweep error', e);
    }
  };
  void sweep();
  const sweeper = setInterval(sweep, 5 * 60_000);

  return {
    stop() {
      clearInterval(sweeper);
    },
    stats: () => ({
      online: sockets.size,
      searching: Object.fromEntries([...queues].map(([k, q]) => [k, q.length])),
      inDuels: matchOf.size,
    }),
  };
}
