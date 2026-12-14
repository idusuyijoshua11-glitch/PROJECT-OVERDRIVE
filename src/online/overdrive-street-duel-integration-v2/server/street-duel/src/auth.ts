// Works out who is connecting from the Supabase login token the game sends.

import { createClient } from '@supabase/supabase-js';

export interface Identity {
  userId: string;
  name: string;
}

export type Authenticator = (token: string) => Promise<Identity | null>;

export function supabaseAuthenticator(url: string, serviceRoleKey: string): Authenticator {
  const db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  return async (token) => {
    if (!token) return null;
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return null;
    const u = data.user;
    const name =
      (u.user_metadata?.username as string | undefined) ??
      (u.user_metadata?.name as string | undefined) ??
      u.email?.split('@')[0] ??
      'Driver';
    return { userId: u.id, name };
  };
}

/** Local testing only: a token like "dev:ace" logs in as user "ace". */
export const devAuthenticator: Authenticator = async (token) => {
  const m = /^dev:([\w-]{1,40})$/.exec(token ?? '');
  return m ? { userId: m[1], name: m[1] } : null;
};
