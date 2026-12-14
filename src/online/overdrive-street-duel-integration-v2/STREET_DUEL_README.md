# PROJECT OVERDRIVE — STREET DUEL INTEGRATION PACK

This ZIP contains the Street Duel module and its separate multiplayer server. It intentionally does **not** include `src/App.tsx`, so your existing Overdrive app entry point will not be overwritten.

## 1. Copy the files

Extract this ZIP into the root of your existing Overdrive project, merging folders when Windows asks.

Included paths:

- `src/online/street-duel/` — React/TypeScript Street Duel UI, race component, hooks, API, styles and shared types.
- `server/street-duel/` — separate Node.js + Socket.io multiplayer server, tests and server dependencies.
- `supabase/migrations/20261213000000_street_duel.sql` — database schema and transaction functions.

Do not move `server/` or `supabase/` inside `src/`.

## 2. Install frontend dependency

From the Overdrive project root:

```bash
npm install socket.io-client
```

The project already uses Supabase, so keep using its existing `@supabase/supabase-js` client.

## 3. Add the server URL

Add this to the root `.env` file:

```env
VITE_DUEL_SERVER_URL=http://localhost:8787
```

Use your deployed server URL when hosting the game.

## 4. Connect it to your existing app

The module exports `StreetDuel` from `src/online/street-duel`.

Example usage (adapt the navigation and Supabase import to your existing App structure):

```tsx
import { StreetDuel } from './online/street-duel';
import { supabase } from './lib/supabase';

<StreetDuel
  supabase={supabase}
  serverUrl={import.meta.env.VITE_DUEL_SERVER_URL}
  onExit={() => setScreen('LOBBY')}
/>
```

Do not replace your current `App.tsx` with a file from this pack. Integrate the import, screen state and entry button into your existing app deliberately.

## 5. Apply the Supabase migration

Open Supabase Dashboard → SQL Editor, then run:

`supabase/migrations/20261213000000_street_duel.sql`

This adapted migration uses `player_profiles.cash` and `player_profiles.level`, and extends your existing `player_wallets` table using its `player_id` column by adding `tickets`, `last_daily_claim`, `created_at` and `updated_at`. It does not read, create, change or spend `premium_currency`. Ticket purchases use the shared `player_profiles.cash` balance only. Back up your database before applying it.

## 6. Configure and run the multiplayer server

Open a terminal:

```bash
cd server/street-duel
npm install
```

Copy `.env.example` to `.env` and fill in:

```env
PORT=8787
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
CORS_ORIGINS=http://localhost:5173
DEV_MEMORY_BANK=0
```

**Never put `SUPABASE_SERVICE_ROLE_KEY` in the frontend `.env` or browser code.** It belongs only in the server's environment.

Start locally:

```bash
npm run dev
```

Other useful commands:

```bash
npm test
npm run typecheck
npm run sync-shared
```

The server is a separate long-running Node process and needs a host that supports WebSockets for production.

## 7. Important integration and security notes

- The Street Duel README in the original archive describes fixed district entry amounts and winner payouts. Check `src/online/street-duel/shared/config.ts` and the SQL migration together before changing amounts.
- The module uses `player_profiles.cash` as the game-currency balance.
- Street Duel tickets live on the existing `player_wallets` row keyed by `player_id`.
- Gems are not part of this Street Duel build; `premium_currency` is left untouched.
- The original project notes warn that the existing app may save `cash` directly from the browser. If that is still true, a player may manipulate their balance. Do not enable competitive entry fees for real players until cash changes across Garage, Pass, Vault and Street Duel are enforced server-side.
- This pack has not been merged into your current `App.tsx`, and no compatibility/build test against your current Overdrive project has been performed.

## Files retained

The frontend module, server source, server tests, server package files, environment example, TypeScript config, shared protocol/config/track files, SQL migration and this guide are included. The original `src/App.tsx` is deliberately excluded to protect your current app.
