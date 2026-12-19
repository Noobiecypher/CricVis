import { makeApi } from './api.js';
import { env, publicKey, send, site, store, url } from './env.js';

declare const Deno: { serve(h: (r: Request) => Promise<Response>): void };

/** Supabase's own sign-in service checks the token, so a signed-out or deleted player is refused at once. */
async function playerFrom(token: string) {
  const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: publicKey, authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const u = await res.json() as { id: string; email?: string; email_confirmed_at?: string };
  return u.email && u.email_confirmed_at ? { id: u.id, email: u.email.toLowerCase() } : null;
}

// Google's own button, once the site's address is allowed on the OAuth client (secret GOOGLE_BUTTON=on).
const googleClientId = env('GOOGLE_BUTTON') === 'on' ? env('GOOGLE_CLIENT_ID') : undefined;

Deno.serve(makeApi({ store, auth: { url: `${url}/auth/v1`, key: publicKey, googleClientId }, site, send, playerFrom }));
