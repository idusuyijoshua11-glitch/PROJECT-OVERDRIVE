
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { MemoryBank, SupabaseBank, type Bank } from './bank.js';
import { devAuthenticator, supabaseAuthenticator, type Authenticator } from './auth.js';
import { createDuelServer, type DuelIO } from './duelServer.js';

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

dotenv.config({
  path: path.resolve(currentDir, '../../../../../../.env'),
});

const port = Number(process.env.PORT ?? 8787);
const devMode = process.env.DEV_MEMORY_BANK === '1';
const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

let bank: Bank;
let auth: Authenticator;

if (devMode) {
  console.warn('[duel] DEV_MEMORY_BANK=1 — fake wallets in memory, logins not checked. Never use in production.');
  bank = new MemoryBank();
  auth = devAuthenticator;
} else {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error('[duel] Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see .env.example).');
    process.exit(1);
  }

  bank = new SupabaseBank(url, key);
  auth = supabaseAuthenticator(url, key);
}

const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, ...duel.stats() }));
    return;
  }

  res.writeHead(404).end();
});

const io: DuelIO = new Server(http, {
  cors: { origin: origins },
  pingInterval: 5000,
  pingTimeout: 8000,
});

const duel = createDuelServer(io, bank, auth);

http.listen(port, () => console.log(`[duel] Street Duel server on :${port}`));
