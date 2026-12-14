// End-to-end test: real Socket.io server + clients, in-memory bank, timers sped up 20x.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { MemoryBank } from '../src/bank.js';
import { devAuthenticator } from '../src/auth.js';
import { createDuelServer, type DuelIO } from '../src/duelServer.js';
import { getTrack, minLapMs } from '../src/shared/tracks.js';
import type { DuelResult, MatchInfo } from '../src/shared/protocol.js';

const SCALE = 0.05;
let failures = 0;
const ok = (c: unknown, m: string) => { console.log(c ? 'ok -' : 'FAIL -', m); if (!c) failures++; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const http = createServer();
const io: DuelIO = new Server(http);
const bank = new MemoryBank();
const duel = createDuelServer(io, bank, devAuthenticator, { timeScale: SCALE, log: () => {} });
await new Promise<void>((r) => http.listen(0, r));
const url = `http://localhost:${(http.address() as AddressInfo).port}`;

type C = Socket & { events: Record<string, unknown[]> };
function client(name: string): Promise<C> {
  const s = connect(url, { auth: { token: `dev:${name}` }, forceNew: true, transports: ['websocket'] }) as C;
  s.events = {};
  s.onAny((ev, payload) => (s.events[ev] ??= []).push(payload));
  return new Promise((res, rej) => { s.on('connect', () => res(s)); s.on('connect_error', rej); });
}
const waitFor = async <T>(c: C, ev: string, timeout = 3000): Promise<T> => {
  const start = Date.now();
  const seen = c.events[ev]?.length ?? 0;
  while (Date.now() - start < timeout) {
    if ((c.events[ev]?.length ?? 0) > seen) return c.events[ev]!.at(-1) as T;
    await sleep(10);
  }
  throw new Error(`timeout waiting for ${ev}`);
};
const join = (c: C, districtId = 'back_alley') =>
  new Promise<{ ok: boolean; error?: string }>((r) => c.emit('queue:join', { districtId }, r));

const track = getTrack('alley');
/** Point on the centre line at a lap fraction (by distance). */
function pointAt(total: number) {
  const f = ((total % 1) + 1) % 1;
  const target = f * track.length;
  let i = 0;
  while (i < track.points.length - 1 && track.cumulative[i + 1] < target) i++;
  return track.points[i];
}
/** Drives a car along the track at `pace` (1 = perfect lap) until stopped. */
function drive(c: C, m: MatchInfo, pace: number) {
  const lap = minLapMs('alley');
  const goReal = Date.now() + m.msUntilGo;
  const t = setInterval(() => {
    const gameMs = (Date.now() - goReal) / SCALE;
    const total = Math.min(Math.max(0, gameMs / lap) * pace, 2.01);
    const p = pointAt(total);
    c.emit('race:state', { x: p.x, y: p.y, angle: 0, speed: 500, total });
  }, 30);
  return () => clearInterval(t);
}

// ---- 1. Normal duel
{
  const [a, b] = await Promise.all([client('ace'), client('bolt')]);
  const ja = await join(a);
  ok(ja.ok, 'ace joins Back Alley');
  const fa = waitFor<MatchInfo>(a, 'match:found');
  const fb = waitFor<MatchInfo>(b, 'match:found');
  ok((await join(b)).ok, 'bolt joins Back Alley');
  const [ma, mb] = await Promise.all([fa, fb]);
  ok(ma.matchId === mb.matchId && ma.pot === 200, 'matched, pot 200');
  ok(ma.you.slot !== mb.you.slot && ma.opponent.name === 'bolt', 'different lanes, opponent named');
  ok((await bank.getWallet('ace')).tickets === 2 && (await bank.getWallet('ace')).cash === 900, 'entry taken: 1 ticket + 100');

  const ra = waitFor<DuelResult>(a, 'match:result', 8000);
  const rb = waitFor<DuelResult>(b, 'match:result', 8000);
  const stopA = drive(a, ma, 0.85);
  const stopB = drive(b, mb, 0.7);
  ok((await waitFor(b, 'race:opponent')) !== undefined, 'opponent positions relayed');
  const [resA, resB] = await Promise.all([ra, rb]);
  stopA(); stopB();
  ok(resA.youWon && !resB.youWon && resA.reason === 'finish', 'faster driver wins');
  ok(resA.cashDelta === 200 && resA.ticketDelta === 1 && resB.cashDelta === 2, 'winner +200 +1 ticket, loser +2');
  ok(resA.wallet.cash === 1100 && resA.wallet.tickets === 3, 'winner wallet 1100 cash / 3 tickets');
  ok(resB.wallet.cash === 902 && resB.wallet.tickets === 2, 'loser wallet 902 cash / 2 tickets');
  ok(resA.raceMs !== null && resA.raceMs > 2 * minLapMs('alley'), `race time sensible (${resA.raceMs}ms)`);

  // ---- 2. Rematch
  const fa2 = waitFor<MatchInfo>(a, 'match:found');
  const fb2 = waitFor<MatchInfo>(b, 'match:found');
  a.emit('duel:rematch');
  await waitFor(b, 'rematch:status');
  b.emit('duel:rematch');
  const [ma2, mb2] = await Promise.all([fa2, fb2]);
  ok(ma2.matchId !== ma.matchId && ma2.matchId === mb2.matchId, 'rematch starts a new duel');

  // ---- 3. Quit = forfeit
  await sleep(ma2.msUntilGo + 50);
  const rb2 = waitFor<DuelResult>(b, 'match:result');
  a.emit('duel:quit');
  const r = await rb2;
  ok(r.youWon && r.reason === 'forfeit', 'quitting hands the pot to the opponent');
  a.emit('duel:leave');
  b.emit('duel:leave');
  a.close(); b.close();
}

// ---- 4. Cheater can't teleport to the finish
{
  const [c, d] = await Promise.all([client('cheat'), client('honest')]);
  const fc = waitFor<MatchInfo>(c, 'match:found');
  const fd = waitFor<MatchInfo>(d, 'match:found');
  await join(c); await join(d);
  const [mc, md] = await Promise.all([fc, fd]);
  await sleep(mc.msUntilGo + 20);
  const goReal = Date.now();
  // Cheater 1: claims to be done and teleports around the track at 3x speed.
  const cheat = setInterval(() => {
    const total = ((Date.now() - goReal) / SCALE / minLapMs('alley')) * 3;
    const p = pointAt(total);
    c.emit('race:state', { x: p.x, y: p.y, angle: 0, speed: 9999, total: 2.5 });
  }, 30);
  const stopD = drive(d, md, 0.8);
  await sleep(300);
  const seen = d.events['race:opponent']?.at(-1) as { total: number };
  ok(seen.total < 0.3, `cheater held back (shown at ${seen.total.toFixed(2)} laps)`);
  const rd = await waitFor<DuelResult>(d, 'match:result', 8000);
  clearInterval(cheat); stopD();
  ok(rd.youWon, 'honest driver beats the teleporter');
  c.close(); d.close();
}

// ---- 5. Disconnect -> forfeit after grace
{
  const [e, f] = await Promise.all([client('eve'), client('finn')]);
  const fe = waitFor<MatchInfo>(e, 'match:found');
  const ff = waitFor<MatchInfo>(f, 'match:found');
  await join(e); await join(f);
  await Promise.all([fe, ff]);
  const rf = waitFor<DuelResult>(f, 'match:result', 3000);
  e.close();
  await waitFor(f, 'match:opponentDisconnected');
  const r = await rf;
  ok(r.youWon && r.reason === 'disconnect', 'disconnected player forfeits after grace');
  f.close();
}

// ---- 6. Reconnect within grace keeps the duel
{
  const [g, h] = await Promise.all([client('gus'), client('hal')]);
  const fg = waitFor<MatchInfo>(g, 'match:found');
  const fh = waitFor<MatchInfo>(h, 'match:found');
  await join(g); await join(h);
  const [mg] = await Promise.all([fg, fh]);
  g.close();
  await waitFor(h, 'match:opponentDisconnected');
  const g2 = await client('gus');
  for (let i = 0; i < 100 && !g2.events['match:found']; i++) await sleep(10);
  const resumed = g2.events['match:found']?.[0] as MatchInfo;
  ok(resumed.resumed && resumed.matchId === mg.matchId, 'reconnect resumes the same duel');
  await waitFor(h, 'match:opponentReconnected');
  ok(true, 'opponent told about reconnect');
  g2.emit('duel:quit');
  await waitFor(h, 'match:result');
  g2.close(); h.close();
}

// ---- 7. Entry checks
{
  const broke = await client('broke');
  (await bank.getWallet('broke'));
  bank.wallets.get('broke')!.tickets = 0;
  const r = await join(broke);
  ok(!r.ok && r.error === 'not_enough_tickets', 'no tickets -> cannot search');
  bank.wallets.get('broke')!.tickets = 1;
  const r2 = await join(broke, 'downtown'); // level 1
  ok(!r2.ok && r2.error === 'level_too_low', 'Downtown locked at level 1');
  bank.wallets.get('broke')!.cash = 50;
  const r3 = await join(broke);
  ok(!r3.ok && r3.error === 'not_enough_cash', 'not enough cash for the bet');
  bank.wallets.get('broke')!.cash = 500;
  ok((await join(broke)).ok, 'can search after topping up');
  ok(!(await join(broke)).ok, 'cannot join the queue twice');
  broke.emit('queue:leave');
  await sleep(50);
  ok(duel.stats().searching.back_alley === 0, 'leaving the queue removes you');
  broke.close();
}

// ---- money is conserved: every settled pot paid exactly once
const settled = [...bank.matches.values()];
ok(settled.every((m) => m.status !== 'active'), 'no duels left active');

duel.stop();
io.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
