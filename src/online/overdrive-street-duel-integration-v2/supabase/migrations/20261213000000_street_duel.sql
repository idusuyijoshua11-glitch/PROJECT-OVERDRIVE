-- =====================================================================
-- PROJECT OVERDRIVE · STREET DUEL  (v2 — uses player_profiles for cash + level)
--
-- Cash  -> player_profiles.cash   (the same cash the Garage, Pass and Vault use)
-- Level -> player_profiles.level  (unlocks districts)
-- Tickets -> existing player_wallets (player_id); no separate gems balance.
--
-- Money rules
--   * Entering a duel costs 1 ticket + the district's fixed cash bet.
--   * Winner takes the whole pot (bet x 2) + 1 guaranteed ticket.
--   * Loser gets 2 cash.
--   * Cancelled duels refund the ticket and the bet to both players.
--   * Tickets are purchased with the shared Overdrive cash balance only.
--
-- Safe to run on a fresh database AND on top of the first Street Duel migration.
-- Only the duel server (service_role) can start, settle or cancel duels.
-- =====================================================================

-- ---------- Settings -------------------------------------------------
create table if not exists public.sd_settings (
  id                    boolean primary key default true check (id),
  starting_tickets      int     not null default 3,
  daily_ticket_target   int     not null default 3,
  ticket_price_cash     bigint  not null default 200,
  loser_consolation     bigint  not null default 2,
  winner_ticket_bonus   int     not null default 1
);
insert into public.sd_settings (id) values (true) on conflict (id) do nothing;
-- Columns from the first version that no longer apply:
alter table public.sd_settings drop column if exists starting_cash;
alter table public.sd_settings drop column if exists xp_win;
alter table public.sd_settings drop column if exists xp_loss;
alter table public.sd_settings drop column if exists xp_per_level;

-- ---------- Existing Overdrive wallet + Street Duel tickets ------------
-- Keep the existing player_id, cash and premium_currency columns intact.
-- Street Duel uses player_profiles.cash for cash and adds only tickets here.
create table if not exists public.player_wallets (
  player_id        uuid primary key references auth.users (id) on delete cascade,
  tickets          int not null default 0 check (tickets >= 0),
  last_daily_claim date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.player_wallets
  add column if not exists tickets int not null default 0 check (tickets >= 0),
  add column if not exists last_daily_claim date,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ---------- Districts ------------------------------------------------
create table if not exists public.sd_districts (
  id            text primary key,
  name          text   not null,
  unlock_level  int    not null,
  bet           bigint not null check (bet > 0),
  ticket_cost   int    not null default 1 check (ticket_cost > 0),
  sort_order    int    not null
);
insert into public.sd_districts (id, name, unlock_level, bet, ticket_cost, sort_order) values
  ('back_alley',      'Back Alley',       1,   100, 1, 1),
  ('harbor_docks',    'Harbor Docks',     5,   500, 1, 2),
  ('downtown',        'Downtown',        10,  1000, 1, 3),
  ('neon_highway',    'Neon Highway',    20,  5000, 1, 4),
  ('skyline_circuit', 'Skyline Circuit', 30, 10000, 1, 5)
on conflict (id) do update
  set name = excluded.name, unlock_level = excluded.unlock_level,
      bet = excluded.bet, ticket_cost = excluded.ticket_cost, sort_order = excluded.sort_order;

-- ---------- Matches --------------------------------------------------
create table if not exists public.sd_matches (
  id           uuid primary key,
  district_id  text   not null references public.sd_districts (id),
  player1      uuid   not null references auth.users (id),
  player2      uuid   not null references auth.users (id),
  bet          bigint not null,
  ticket_cost  int    not null,
  status       text   not null default 'active' check (status in ('active', 'settled', 'cancelled')),
  winner       uuid   references auth.users (id),
  reason       text,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz,
  check (player1 <> player2)
);
create index if not exists sd_matches_active_idx on public.sd_matches (status, created_at);
create index if not exists sd_matches_p1_idx on public.sd_matches (player1, created_at desc);
create index if not exists sd_matches_p2_idx on public.sd_matches (player2, created_at desc);

-- ---------- Ledger (audit trail of every Street Duel change) ---------
create table if not exists public.wallet_ledger (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  match_id      uuid references public.sd_matches (id),
  kind          text not null,
  cash_delta    bigint not null default 0,
  ticket_delta  int    not null default 0,
  gem_delta     int    not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists wallet_ledger_user_idx on public.wallet_ledger (user_id, created_at desc);

-- ---------- Row level security ---------------------------------------
alter table public.sd_settings     enable row level security;
alter table public.player_wallets  enable row level security;
alter table public.sd_districts    enable row level security;
alter table public.sd_matches      enable row level security;
alter table public.wallet_ledger   enable row level security;

drop policy if exists "read settings" on public.sd_settings;
create policy "read settings" on public.sd_settings for select using (true);
drop policy if exists "read own wallet" on public.player_wallets;
create policy "read own wallet" on public.player_wallets for select using (auth.uid() = player_id);
drop policy if exists "read districts" on public.sd_districts;
create policy "read districts" on public.sd_districts for select using (true);
drop policy if exists "read own matches" on public.sd_matches;
create policy "read own matches" on public.sd_matches for select
  using (auth.uid() = player1 or auth.uid() = player2);
drop policy if exists "read own ledger" on public.wallet_ledger;
create policy "read own ledger" on public.wallet_ledger for select using (auth.uid() = user_id);

-- ---------- Remove first-version helpers -----------------------------
drop trigger  if exists sd_on_auth_user_created on auth.users;
drop function if exists public.sd_on_new_user();
drop function if exists public.sd_level_for_xp(int);
drop function if exists public.sd_wallet_json(public.player_wallets);
drop function if exists public.sd_ensure_wallet(uuid, text);

-- ---------- Helpers --------------------------------------------------
-- Ensures a ticket row exists in the existing Overdrive wallet.
create or replace function public.sd_ensure_wallet(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s public.sd_settings;
begin
  select * into s from public.sd_settings where id;
  insert into public.player_wallets (player_id, tickets) values (p_user, s.starting_tickets)
  on conflict (player_id) do nothing;
  if found then
    insert into public.wallet_ledger (user_id, kind, ticket_delta)
    values (p_user, 'starting_tickets', s.starting_tickets);
  end if;
end $$;

-- Everything Street Duel shows for one player: cash + level (player_profiles)
-- and tickets (player_wallets). Returns null if the player has no profile.
create or replace function public.sd_wallet_for(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  pr record;
  w  public.player_wallets;
begin
  select id, username, level, cash into pr from public.player_profiles where id = p_user;
  if not found then return null; end if;
  perform public.sd_ensure_wallet(p_user);
  select * into w from public.player_wallets where player_id = p_user;
  return jsonb_build_object(
    'user_id', p_user,
    'display_name', pr.username,
    'cash', coalesce(pr.cash, 0),
    'level', coalesce(pr.level, 1),
    'xp', 0,
    'tickets', w.tickets,
    'last_daily_claim', w.last_daily_claim);
end $$;

-- =====================================================================
-- PLAYER FUNCTIONS (called from the game with the player's login)
-- =====================================================================

create or replace function public.sd_get_my_wallet()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return public.sd_wallet_for(auth.uid());
end $$;

-- Free daily tickets: tops the player up to 3, once per UTC day, only if under 3.
create or replace function public.sd_claim_daily_tickets()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.sd_settings;
  w public.player_wallets;
  given int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from public.sd_settings where id;
  perform public.sd_ensure_wallet(auth.uid());
  select * into w from public.player_wallets where player_id = auth.uid() for update;

  if w.last_daily_claim = (now() at time zone 'utc')::date then
    return jsonb_build_object('ok', false, 'reason', 'already_claimed', 'wallet', public.sd_wallet_for(w.player_id));
  end if;
  if w.tickets >= s.daily_ticket_target then
    return jsonb_build_object('ok', false, 'reason', 'enough_tickets', 'wallet', public.sd_wallet_for(w.player_id));
  end if;

  given := s.daily_ticket_target - w.tickets;
  update public.player_wallets
     set tickets = s.daily_ticket_target, last_daily_claim = (now() at time zone 'utc')::date, updated_at = now()
   where player_id = w.player_id;
  insert into public.wallet_ledger (user_id, kind, ticket_delta) values (w.player_id, 'daily_tickets', given);
  return jsonb_build_object('ok', true, 'given', given, 'wallet', public.sd_wallet_for(w.player_id));
end $$;

-- Buy tickets using the shared Overdrive cash balance only.
create or replace function public.sd_buy_tickets(p_qty int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.sd_settings;
  w public.player_wallets;
  have_cash numeric;
  cost bigint;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 50 then
    return jsonb_build_object('ok', false, 'reason', 'bad_quantity');
  end if;
  select * into s from public.sd_settings where id;
  perform public.sd_ensure_wallet(me);
  select cash into have_cash from public.player_profiles where id = me for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_profile'); end if;
  select * into w from public.player_wallets where player_id = me for update;
  cost := s.ticket_price_cash * p_qty;
  if coalesce(have_cash, 0) < cost then
    return jsonb_build_object('ok', false, 'reason', 'not_enough_cash', 'wallet', public.sd_wallet_for(me));
  end if;
  update public.player_profiles set cash = cash - cost where id = me;
  update public.player_wallets set tickets = tickets + p_qty, updated_at = now() where player_id = me;
  insert into public.wallet_ledger (user_id, kind, cash_delta, ticket_delta) values (me, 'buy_tickets_cash', -cost, p_qty);
  return jsonb_build_object('ok', true, 'wallet', public.sd_wallet_for(me));
end $$;

-- =====================================================================
-- SERVER FUNCTIONS (duel server only, via the service_role key)
-- =====================================================================

-- Takes 1 ticket + the bet from BOTH players in one transaction, or from neither.
create or replace function public.sd_start_duel(
  p_match_id uuid, p_district text, p_player1 uuid, p_player2 uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d public.sd_districts;
  pr record;
  w public.player_wallets;
  pid uuid;
begin
  if p_player1 = p_player2 then
    return jsonb_build_object('ok', false, 'reason', 'same_player');
  end if;
  select * into d from public.sd_districts where id = p_district;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_district');
  end if;
  perform public.sd_ensure_wallet(p_player1);
  perform public.sd_ensure_wallet(p_player2);

  -- Lock both players in a fixed order so two duels can't deadlock.
  for pid in select unnest(array[p_player1, p_player2]) order by 1 loop
    select level, cash into pr from public.player_profiles where id = pid for update;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'no_profile', 'user_id', pid);
    end if;
    select * into w from public.player_wallets where player_id = pid for update;
    if coalesce(pr.level, 1) < d.unlock_level then
      return jsonb_build_object('ok', false, 'reason', 'level_too_low', 'user_id', pid);
    end if;
    if w.tickets < d.ticket_cost then
      return jsonb_build_object('ok', false, 'reason', 'not_enough_tickets', 'user_id', pid);
    end if;
    if coalesce(pr.cash, 0) < d.bet then
      return jsonb_build_object('ok', false, 'reason', 'not_enough_cash', 'user_id', pid);
    end if;
  end loop;

  insert into public.sd_matches (id, district_id, player1, player2, bet, ticket_cost)
  values (p_match_id, d.id, p_player1, p_player2, d.bet, d.ticket_cost);
  update public.player_profiles set cash = cash - d.bet where id in (p_player1, p_player2);
  update public.player_wallets set tickets = tickets - d.ticket_cost, updated_at = now()
   where player_id in (p_player1, p_player2);
  insert into public.wallet_ledger (user_id, match_id, kind, cash_delta, ticket_delta) values
    (p_player1, p_match_id, 'duel_entry', -d.bet, -d.ticket_cost),
    (p_player2, p_match_id, 'duel_entry', -d.bet, -d.ticket_cost);

  return jsonb_build_object('ok', true, 'match_id', p_match_id, 'bet', d.bet, 'pot', d.bet * 2);
end $$;

-- Pays the winner exactly once. Calling it again does nothing.
create or replace function public.sd_settle_duel(p_match_id uuid, p_winner uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.sd_settings;
  m public.sd_matches;
  loser uuid;
begin
  select * into s from public.sd_settings where id;
  select * into m from public.sd_matches where id = p_match_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_match'); end if;
  if m.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'already_' || m.status); end if;
  if p_winner not in (m.player1, m.player2) then
    return jsonb_build_object('ok', false, 'reason', 'winner_not_in_match');
  end if;
  loser := case when p_winner = m.player1 then m.player2 else m.player1 end;

  update public.player_profiles set cash = cash + m.bet * 2 where id = p_winner;
  update public.player_wallets set tickets = tickets + s.winner_ticket_bonus, updated_at = now() where player_id = p_winner;
  update public.player_profiles set cash = cash + s.loser_consolation where id = loser;
  update public.sd_matches set status = 'settled', winner = p_winner, reason = p_reason, finished_at = now()
   where id = m.id;
  insert into public.wallet_ledger (user_id, match_id, kind, cash_delta, ticket_delta) values
    (p_winner, m.id, 'duel_win',  m.bet * 2, s.winner_ticket_bonus),
    (loser,    m.id, 'duel_loss', s.loser_consolation, 0);

  return jsonb_build_object(
    'ok', true, 'pot', m.bet * 2,
    'winner', jsonb_build_object('user_id', p_winner, 'cash_delta', m.bet * 2,
                                 'ticket_delta', s.winner_ticket_bonus, 'xp_delta', 0,
                                 'wallet', public.sd_wallet_for(p_winner)),
    'loser',  jsonb_build_object('user_id', loser, 'cash_delta', s.loser_consolation,
                                 'ticket_delta', 0, 'xp_delta', 0,
                                 'wallet', public.sd_wallet_for(loser)));
end $$;

-- Gives both players their ticket and bet back. Only works on active duels.
create or replace function public.sd_cancel_duel(p_match_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.sd_matches;
begin
  select * into m from public.sd_matches where id = p_match_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_match'); end if;
  if m.status <> 'active' then return jsonb_build_object('ok', false, 'reason', 'already_' || m.status); end if;
  update public.player_profiles set cash = cash + m.bet where id in (m.player1, m.player2);
  update public.player_wallets set tickets = tickets + m.ticket_cost, updated_at = now()
   where player_id in (m.player1, m.player2);
  update public.sd_matches set status = 'cancelled', reason = p_reason, finished_at = now() where id = m.id;
  insert into public.wallet_ledger (user_id, match_id, kind, cash_delta, ticket_delta) values
    (m.player1, m.id, 'duel_refund', m.bet, m.ticket_cost),
    (m.player2, m.id, 'duel_refund', m.bet, m.ticket_cost);
  return jsonb_build_object('ok', true);
end $$;

-- Safety net: refunds duels left 'active' (e.g. the server crashed mid-race).
create or replace function public.sd_cancel_stale_duels(p_older_than interval default interval '15 minutes')
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.sd_matches where status = 'active' and created_at < now() - p_older_than loop
    perform public.sd_cancel_duel(r.id, 'stale');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Permissions ----------------------------------------------
revoke all on function public.sd_ensure_wallet(uuid)                   from public, anon, authenticated;
revoke all on function public.sd_wallet_for(uuid)                      from public, anon, authenticated;
revoke all on function public.sd_start_duel(uuid, text, uuid, uuid)    from public, anon, authenticated;
revoke all on function public.sd_settle_duel(uuid, uuid, text)         from public, anon, authenticated;
revoke all on function public.sd_cancel_duel(uuid, text)               from public, anon, authenticated;
revoke all on function public.sd_cancel_stale_duels(interval)          from public, anon, authenticated;
grant execute on function public.sd_ensure_wallet(uuid)                to service_role;
grant execute on function public.sd_wallet_for(uuid)                   to service_role;
grant execute on function public.sd_start_duel(uuid, text, uuid, uuid) to service_role;
grant execute on function public.sd_settle_duel(uuid, uuid, text)      to service_role;
grant execute on function public.sd_cancel_duel(uuid, text)            to service_role;
grant execute on function public.sd_cancel_stale_duels(interval)       to service_role;

revoke all on function public.sd_get_my_wallet()           from public, anon;
revoke all on function public.sd_claim_daily_tickets()     from public, anon;
revoke all on function public.sd_buy_tickets(int)              from public, anon;
grant execute on function public.sd_get_my_wallet()        to authenticated;
grant execute on function public.sd_claim_daily_tickets()  to authenticated;
grant execute on function public.sd_buy_tickets(int)           to authenticated;
