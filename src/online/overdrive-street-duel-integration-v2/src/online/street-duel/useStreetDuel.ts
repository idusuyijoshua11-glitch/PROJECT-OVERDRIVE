// Connects to the duel server and tracks where the player is in the duel flow.

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DUEL_RULES } from './shared/config';
import type {
  Ack, CarState, ClientToServer, DuelResult, MatchInfo, ServerToClient, Wallet,
} from './shared/protocol';
import { buyTickets, claimDailyTickets, fetchWallet, SHOP_REASON_TEXT } from './api';

export type DuelPhase = 'connecting' | 'lobby' | 'searching' | 'match' | 'results';

export interface OpponentSnapshot {
  state: CarState;
  receivedAt: number;
}

export interface StreetDuelOptions {
  serverUrl: string;
  /** Your Supabase client (used for the login token, daily tickets and the ticket shop). */
  supabase?: SupabaseClient;
  /** Override how the login token is found (for example in local testing). */
  getToken?: () => Promise<string | null>;
  /** Called whenever cash/tickets change, so the rest of the game can show the new cash. */
  onWalletChange?: (w: Wallet) => void;
}

export interface RematchState {
  you: boolean;
  opponent: boolean;
  expiresAt: number;
  off?: 'declined' | 'expired' | 'cant_afford';
}

type DuelClient = Socket<ServerToClient, ClientToServer>;

export function useStreetDuel({ serverUrl, supabase, getToken, onWalletChange }: StreetDuelOptions) {
  const [phase, setPhase] = useState<DuelPhase>('connecting');
  const [connected, setConnected] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [searching, setSearching] = useState<{ districtId: string; players: number } | null>(null);
  const [match, setMatch] = useState<(MatchInfo & { goAt: number }) | null>(null);
  const [result, setResult] = useState<DuelResult | null>(null);
  const [rematch, setRematch] = useState<RematchState | null>(null);
  const [opponentAwayUntil, setOpponentAwayUntil] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const socketRef = useRef<DuelClient | null>(null);
  const opponentRef = useRef<OpponentSnapshot | null>(null);
  const lastSentRef = useRef(0);
  const lastFoundRef = useRef(0);
  const phaseRef = useRef<DuelPhase>('connecting');
  phaseRef.current = phase;
  const onWalletRef = useRef(onWalletChange);
  onWalletRef.current = onWalletChange;
  useEffect(() => {
    if (wallet) onWalletRef.current?.(wallet);
  }, [wallet]);

  const tokenFn = useCallback(async () => {
    if (getToken) return getToken();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, [getToken, supabase]);

  // -------------------------------------------------------------- socket
  useEffect(() => {
    const socket: DuelClient = io(serverUrl, {
      transports: ['websocket'],
      auth: (cb) => {
        tokenFn().then((token) => cb({ token: token ?? '' }), () => cb({ token: '' }));
      },
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setNotice(null);
      if (phaseRef.current === 'connecting') setPhase('lobby');
      // If we were searching when the connection dropped, the server forgot us.
      if (phaseRef.current === 'searching') {
        setSearching(null);
        setPhase('lobby');
      }
      // Mid-race reconnect: the server resends the duel. If it doesn't, the duel ended without us.
      if (phaseRef.current === 'match') {
        const resumedBefore = Date.now();
        setTimeout(() => {
          if (phaseRef.current === 'match' && lastFoundRef.current < resumedBefore) {
            setMatch(null);
            setPhase('lobby');
            setNotice('You were disconnected too long, so the duel ended.');
          }
        }, 2000);
      }
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => {
      setConnected(false);
      setNotice(err.message === 'unauthorized' ? 'Sign in to play Street Duel.' : "Can't reach the duel server. Retrying…");
    });

    socket.on('wallet', setWallet);
    socket.on('queue:waiting', (p) => setSearching({ districtId: p.districtId, players: p.playersSearching }));

    socket.on('match:found', (m) => {
      lastFoundRef.current = Date.now();
      if (!m.resumed) opponentRef.current = null;
      setMatch({ ...m, goAt: Date.now() + m.msUntilGo });
      setResult(null);
      setRematch(null);
      setSearching(null);
      setOpponentAwayUntil(null);
      setPhase('match');
    });
    socket.on('race:opponent', (s) => {
      opponentRef.current = { state: s, receivedAt: performance.now() };
    });
    socket.on('match:opponentDisconnected', (p) => setOpponentAwayUntil(Date.now() + p.graceMs));
    socket.on('match:opponentReconnected', () => setOpponentAwayUntil(null));

    socket.on('match:result', (r) => {
      setResult(r);
      setWallet(r.wallet);
      setRematch({ you: false, opponent: false, expiresAt: Date.now() + DUEL_RULES.rematchWindowMs });
      setOpponentAwayUntil(null);
      setPhase('results');
    });
    socket.on('match:cancelled', (p) => {
      if (p.wallet) setWallet(p.wallet);
      setMatch(null);
      setPhase('lobby');
      setNotice(p.refunded
        ? 'The duel was cancelled. Your ticket and bet were refunded.'
        : 'The duel was cancelled. Your refund will arrive shortly.');
    });
    socket.on('rematch:status', (p) =>
      setRematch({ you: p.you, opponent: p.opponent, expiresAt: Date.now() + p.expiresInMs }));
    socket.on('rematch:off', (p) => setRematch((r) => (r ? { ...r, off: p.reason } : null)));
    socket.on('error:message', (a) => {
      setNotice(a.message ?? 'Something went wrong.');
      if (phaseRef.current === 'searching') {
        setSearching(null);
        setPhase('lobby');
      }
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [serverUrl, tokenFn]);

  // Reconnect with a fresh token when Supabase refreshes the login.
  useEffect(() => {
    if (!supabase || getToken) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_OUT') {
        const s = socketRef.current;
        if (s && !s.connected) s.connect();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, getToken]);

  // ------------------------------------------------------------- actions
  const search = useCallback((districtId: string) => {
    const s = socketRef.current;
    if (!s?.connected) return;
    setNotice(null);
    setPhase('searching');
    setSearching({ districtId, players: 1 });
    s.emit('queue:join', { districtId }, (a: Ack) => {
      if (!a.ok) {
        setNotice(a.message ?? 'Could not start searching.');
        setSearching(null);
        setPhase('lobby');
      }
    });
  }, []);

  const cancelSearch = useCallback(() => {
    socketRef.current?.emit('queue:leave');
    setSearching(null);
    setPhase('lobby');
  }, []);

  const sendState = useCallback((s: CarState) => {
    const now = performance.now();
    if (now - lastSentRef.current < DUEL_RULES.stateSendIntervalMs) return;
    lastSentRef.current = now;
    socketRef.current?.volatile.emit('race:state', s);
  }, []);

  const quit = useCallback(() => socketRef.current?.emit('duel:quit'), []);
  const requestRematch = useCallback(() => {
    socketRef.current?.emit('duel:rematch');
    setRematch((r) => (r ? { ...r, you: true } : r));
  }, []);
  const backToLobby = useCallback(() => {
    socketRef.current?.emit('duel:leave');
    setMatch(null);
    setResult(null);
    setRematch(null);
    setPhase('lobby');
  }, []);

  const refreshWallet = useCallback(() => {
    socketRef.current?.emit('wallet:get', (w) => w && setWallet(w));
  }, []);

  const runShop = useCallback(async (fn: () => Promise<{ ok: boolean; reason?: string; wallet?: Wallet }>, success: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (r.wallet) setWallet(r.wallet);
      setNotice(r.ok ? success : SHOP_REASON_TEXT[r.reason ?? ''] ?? 'That did not work.');
      return r.ok;
    } catch {
      setNotice('Could not reach the shop. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const claimDaily = useCallback(() => {
    if (!supabase) return Promise.resolve(false);
    return runShop(() => claimDailyTickets(supabase), 'Free daily tickets added! 🎟️');
  }, [supabase, runShop]);

  const buy = useCallback((qty: number) => {
    if (!supabase) return Promise.resolve(false);
    return runShop(() => buyTickets(supabase, qty), `Bought ${qty} ticket${qty > 1 ? 's' : ''} 🎟️`);
  }, [supabase, runShop]);

  // First wallet load straight from Supabase, so the lobby fills in fast.
  useEffect(() => {
    if (!supabase || getToken) return;
    fetchWallet(supabase).then(setWallet).catch(() => {});
  }, [supabase, getToken]);

  return {
    phase, connected, wallet, searching, match, result, rematch, opponentAwayUntil,
    notice, busy, opponentRef, shopAvailable: !!supabase,
    search, cancelSearch, sendState, quit, requestRematch, backToLobby,
    refreshWallet, claimDaily, buy, dismissNotice: () => setNotice(null),
  };
}

export type StreetDuelApi = ReturnType<typeof useStreetDuel>;
