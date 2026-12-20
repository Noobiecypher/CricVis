/**
 * Player sign-in with Supabase Auth. The library is loaded only when it is needed (opening the sign-in box, or
 * checking a session that this browser already has), so the pages stay as light as before.
 */
import { useSyncExternalStore } from 'react';
import type { AuthClient, User } from '@supabase/auth-js';
import { apiUrl } from '../api';
import { HOME, SESSION_KEY } from '../paths';
import { t } from '../i18n';

export interface Player { email: string; name: string | null }
/** googleClientId is there when Google's own button is switched on; otherwise Google goes through Supabase's page. */
interface AuthConfig { url: string; key: string; googleClientId?: string }

let configPromise: Promise<AuthConfig> | null = null;
/** The API knows which sign-in service it was deployed with. The key is the public one, made for browsers. */
function authConfig(): Promise<AuthConfig> {
  configPromise ??= (async () => {
    const base = await apiUrl();
    const r = base ? await fetch(`${base}/config`) : null;
    const auth = r?.ok ? (await r.json()).auth : null;
    if (!auth) throw new Error(t('Sign-in is not set up on this site yet.'));
    return auth;
  })();
  configPromise.catch(() => { configPromise = null; });
  return configPromise;
}

type Client = InstanceType<typeof AuthClient>;
let clientPromise: Promise<Client> | null = null;
function client(): Promise<Client> {
  clientPromise ??= (async () => {
    const [cfg, { AuthClient }] = await Promise.all([authConfig(), import('@supabase/auth-js')]);
    return new AuthClient({
      url: cfg.url, headers: { apikey: cfg.key }, storageKey: SESSION_KEY,
      flowType: 'pkce', persistSession: true, autoRefreshToken: true,
      detectSessionInUrl: false, // finishGoogle() does this, so it can report problems
    });
  })();
  clientPromise.catch(() => { clientPromise = null; });
  return clientPromise;
}

/** Supabase returns errors instead of throwing them. */
function ok<T extends { error: unknown }>(r: T): T { if (r.error) throw r.error; return r; }

// A tiny store so every part of the page sees the same signed-in player.
let player: Player | null = null;
let checked = false;
const listeners = new Set<() => void>();
const set = (p: Player | null) => { player = p; checked = true; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export const currentPlayer = () => player;
export const onPlayer = subscribe;

/** The token for calls to our own API (null when signed out); renewed by itself when it runs out. */
export async function idToken(): Promise<string | null> {
  if (!player) return null;
  const { data } = await (await client()).getSession();
  if (!data.session) set(null);
  return data.session?.access_token ?? null;
}

/** Ask the page to open the sign-in box (from anywhere, e.g. a star tapped while signed out). */
export const askToSignIn = (why?: string) => window.dispatchEvent(new CustomEvent('cav-open-signin', { detail: why ?? null }));

/** The signed-in player (null if none), and whether we have looked yet. */
export function usePlayer() {
  const p = useSyncExternalStore(subscribe, () => player);
  const c = useSyncExternalStore(subscribe, () => checked);
  return { player: p, checked: c };
}

const hasSession = () => { try { return localStorage.getItem(SESSION_KEY) != null; } catch { return false; } };

const asPlayer = (u: User): Player => ({ email: u.email ?? '', name: u.user_metadata?.name || u.user_metadata?.full_name || null });

/** Set when coming back from Google failed, so the sign-in box can say so. */
export let redirectError: string | null = null;

let finishing: Promise<void> | null = null;
/** Google sends the player back with ?code=… (or ?error=…): swap the code for a session and tidy the address. */
function finishGoogle(): Promise<void> {
  finishing ??= (async () => {
    const url = new URL(location.href);
    const code = url.searchParams.get('code');
    if (!code && !url.searchParams.has('error')) return;
    for (const k of ['code', 'error', 'error_code', 'error_description', 'state']) url.searchParams.delete(k);
    history.replaceState(history.state, '', url);
    try {
      if (!code) throw new Error('refused');
      ok(await (await client()).exchangeCodeForSession(code));
      setTimeout(() => window.dispatchEvent(new Event('cav-signed-in'))); // after the player is set: nearest grounds first
    } catch {
      redirectError = t("Google sign-in didn't finish. Try again, or use email.");
      askToSignIn();
    }
  })();
  return finishing;
}

export async function refreshPlayer() {
  await finishGoogle();
  if (!hasSession()) { set(null); return null; }
  try {
    const { data } = ok(await (await client()).getSession());
    const p = data.session ? asPlayer(data.session.user) : null;
    set(p);
    return p;
  } catch {
    set(null);
    return null;
  }
}

/** Plain-language versions of Supabase's errors. */
export function explain(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = (err as { message?: string })?.message ?? String(err);
  const tooMany = t('Too many tries. Wait a few minutes and try again.');
  const map: Record<string, string> = {
    invalid_credentials: t("That email and password don't match."),
    user_already_exists: t("There's already an account with that email. Sign in, or reset the password."),
    email_exists: t("There's already an account with that email. Sign in, or reset the password."),
    otp_expired: t('That code is wrong or has expired. Check the latest email, or ask for a new one.'),
    weak_password: t('The password needs at least 8 characters, with a letter and a number.'),
    email_address_invalid: t('Enter a valid email address.'),
    email_address_not_authorized: t("We can't send emails to that address yet. Try Continue with Google."),
    over_email_send_rate_limit: tooMany,
    over_request_rate_limit: tooMany,
  };
  if (code === 'validation_failed' && /email/i.test(msg)) return t('Enter a valid email address.');
  return map[code] ?? (msg === 'Failed to fetch' ? t("Can't reach the sign-in service. Check your connection and try again.") : msg);
}

const clean = (email: string) => {
  const e = email.trim().toLowerCase();
  if (!e) throw new Error(t('Enter your email.'));
  return e;
};

export type SignInResult = 'done' | 'confirm';

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const e = clean(email);
  if (!password) throw new Error(t('Enter your password.'));
  const r = await (await client()).signInWithPassword({ email: e, password });
  if (r.error?.code === 'email_not_confirmed') { await resendCode(e); return 'confirm'; }
  ok(r);
  await refreshPlayer();
  return 'done';
}

export async function signUp(email: string, password: string, name: string) {
  const { data } = ok(await (await client()).signUp({ email: clean(email), password, options: { data: name.trim() ? { name: name.trim() } : {} } }));
  // For an address that already has an account, Supabase answers as if it worked but with no identities.
  if (data.user && !data.user.identities?.length) throw Object.assign(new Error('exists'), { code: 'user_already_exists' });
}

/** Check the emailed code; a right one also signs the player in. */
export async function confirmSignUp(email: string, code: string) {
  ok(await (await client()).verifyOtp({ email: clean(email), token: code.trim(), type: 'signup' }));
  await refreshPlayer();
}

export async function resendCode(email: string) {
  ok(await (await client()).resend({ type: 'signup', email: clean(email) }));
}

/** Forgot password, step 1: email a one-time code. */
export async function sendResetCode(email: string) {
  verified = null;
  ok(await (await client()).resetPasswordForEmail(clean(email)));
}

/** A code works once, so remember that it was right in case the new password is refused and tried again. */
let verified: string | null = null;

/** Forgot password, step 2: check the code, then save the new password. This also signs the player in. */
export async function setNewPassword(email: string, code: string, password: string) {
  const a = await client();
  const key = `${clean(email)} ${code.trim()}`;
  if (verified !== key) {
    ok(await a.verifyOtp({ email: clean(email), token: code.trim(), type: 'recovery' }));
    verified = key;
  }
  const r = await a.updateUser({ password });
  if (r.error && r.error.code !== 'same_password') throw r.error;
  verified = null;
  await refreshPlayer();
}

/** Whether this site offers "Continue with Google". */
export async function googleAvailable() {
  try {
    const cfg = await authConfig();
    const r = await fetch(`${cfg.url}/settings`, { headers: { apikey: cfg.key } });
    return r.ok && !!(await r.json()).external?.google;
  } catch { return false; }
}

/** The client id for Google's own button, or null to use the redirect below. */
export const googleClientId = () => authConfig().then((c) => c.googleClientId ?? null).catch(() => null);

/** Finish a sign-in made with Google's own button. */
export async function signInWithGoogleToken(token: string, nonce: string) {
  ok(await (await client()).signInWithIdToken({ provider: 'google', token, nonce }));
  await refreshPlayer();
}

/** Off to Google's sign-in page; the player comes back to the landing page, signed in. */
export async function signInWithGoogle() {
  ok(await (await client()).signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}${HOME}` } }));
}

export async function signOut() {
  await (await client()).signOut({ scope: 'local' });
  set(null);
}

/** Load the library ahead of time when the player shows interest (hovering the button), so the box opens instantly. */
export const warmUp = () => { client().catch(() => {}); };
