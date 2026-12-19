// @ts-expect-error resolved by Supabase's runtime
import nodemailer from 'npm:nodemailer@7';
import type { SendMail } from './mail.js';
import { Store } from './store.js';

declare const Deno: { env: { get(k: string): string | undefined } };
export const env = (k: string) => Deno.env.get(k) ?? '';

/** Supabase hands functions their keys itself: newer projects as a JSON map, older ones as single values. */
const key = (map: string, old: string) => {
  try { const v = Object.values(JSON.parse(env(map)) as Record<string, string>)[0]; if (v) return v; } catch { /* older project */ }
  return env(old);
};
export const url = env('SUPABASE_URL');
export const publicKey = key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
export const store = new Store(url, key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'));
/** The site's address, ending in a slash. */
export const site = env('SITE_URL') || 'https://noobiecypher.github.io/cricvis/';

const user = env('GMAIL_USER');
const pass = env('GMAIL_APP_PASSWORD').replace(/\s/g, '');
const transport = user && pass ? nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } }) : null;
/** Gmail, or null until the address and app password are set. */
export const send: SendMail | null = transport
  ? async (m) => { await transport.sendMail({ from: { name: 'Clear Air Window', address: user }, to: m.to, subject: m.subject, text: m.text }); }
  : null;
