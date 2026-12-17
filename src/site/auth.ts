/**
 * Player sign-in with Amazon Cognito (through Amplify). The library is loaded only when it is needed (opening the
 * sign-in box, or checking a session that this browser already has), so the pages stay as light as before.
 */
import { useSyncExternalStore } from 'react';
import { apiUrl } from '../api';

export interface Player { email: string; name: string | null }
interface AuthConfig { region: string; userPoolId: string; userPoolClientId: string; oauth: { domain: string; providers: string[] } | null }

let configPromise: Promise<AuthConfig | null> | null = null;
export function authConfig(): Promise<AuthConfig | null> {
  // /config.json when the build wrote one; otherwise ask the API, which knows the user pool it was deployed with.
  configPromise ??= fetch('/config.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then(async (c) => c?.auth ?? (async () => {
      const base = await apiUrl();
      if (!base) return null;
      const r = await fetch(`${base}/config`);
      return r.ok ? ((await r.json()).auth ?? null) : null;
    })())
    .catch(() => null);
  return configPromise;
}

let libPromise: Promise<typeof import('aws-amplify/auth')> | null = null;
/** Amplify's auth functions, configured once. */
async function lib() {
  libPromise ??= (async () => {
    const cfg = await authConfig();
    if (!cfg) throw new Error('Sign-in is not set up on this site yet.');
    const [{ Amplify }, { Hub }, auth] = await Promise.all([import('aws-amplify'), import('aws-amplify/utils'), import('aws-amplify/auth'), import('aws-amplify/auth/enable-oauth-listener')]);
    const home = `${location.origin}/`;
    Amplify.configure({ Auth: { Cognito: {
      userPoolId: cfg.userPoolId, userPoolClientId: cfg.userPoolClientId,
      loginWith: {
        email: true,
        ...(cfg.oauth ? { oauth: { domain: cfg.oauth.domain, scopes: ['email', 'profile', 'openid'], redirectSignIn: [home], redirectSignOut: [home], responseType: 'code' as const } } : {}),
      },
    } } });
    // Back from Google: finish signing in, then tell the page (which puts the nearest grounds first).
    Hub.listen('auth', ({ payload }) => {
      if (payload.event === 'signInWithRedirect') refreshPlayer().then((p) => { if (p) window.dispatchEvent(new Event('cav-signed-in')); });
      if (payload.event === 'signInWithRedirect_failure') redirectError = 'Google sign-in didn\'t finish. Try again, or use email.';
    });
    return auth;
  })();
  libPromise.catch(() => { libPromise = null; });
  return libPromise;
}

// A tiny store so every part of the page sees the same signed-in player.
let player: Player | null = null;
let checked = false;
const listeners = new Set<() => void>();
const set = (p: Player | null) => { player = p; checked = true; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export const currentPlayer = () => player;
export const onPlayer = subscribe;

/** The ID token for calls to our own API (null when signed out). */
export async function idToken(): Promise<string | null> {
  if (!player) return null;
  const a = await lib();
  const s = await a.fetchAuthSession();
  return s.tokens?.idToken?.toString() ?? null;
}

/** Ask the page to open the sign-in box (from anywhere, e.g. a star tapped while signed out). */
export const askToSignIn = (why?: string) => window.dispatchEvent(new CustomEvent('cav-open-signin', { detail: why ?? null }));

/** The signed-in player (null if none), and whether we have looked yet. */
export function usePlayer() {
  const p = useSyncExternalStore(subscribe, () => player);
  const c = useSyncExternalStore(subscribe, () => checked);
  return { player: p, checked: c };
}

/** Cognito leaves this key in localStorage while a session exists; only then is the library worth loading. */
const hasSession = () => {
  try { return Object.keys(localStorage).some((k) => k.startsWith('CognitoIdentityServiceProvider.') && k.endsWith('.LastAuthUser')); } catch { return false; }
};

/** Set when coming back from Google failed, so the sign-in box can say so. */
export let redirectError: string | null = null;

/** Landing on the site with ?code=…&state=… means Google just sent the player back. */
const backFromGoogle = () => { const q = new URLSearchParams(location.search); return q.has('code') && q.has('state'); };

export async function refreshPlayer() {
  if (backFromGoogle()) { await lib().catch(() => {}); }
  if (!hasSession()) { set(null); return null; }
  try {
    const a = await lib();
    const attrs = await a.fetchUserAttributes();
    const p = { email: attrs.email ?? '', name: attrs.preferred_username || null };
    set(p);
    return p;
  } catch {
    set(null);
    return null;
  }
}

/** Plain-language versions of Cognito's errors. */
export function explain(err: unknown): string {
  const name = (err as { name?: string })?.name ?? '';
  const msg = (err as { message?: string })?.message ?? String(err);
  const map: Record<string, string> = {
    NotAuthorizedException: 'That email and password don\'t match.',
    UserNotFoundException: 'There\'s no account with that email.',
    UsernameExistsException: 'There\'s already an account with that email. Sign in, or reset the password.',
    CodeMismatchException: 'That code isn\'t right. Check the latest email and try again.',
    ExpiredCodeException: 'That code has expired. Ask for a new one.',
    InvalidPasswordException: 'The password needs at least 8 characters, with a letter and a number.',
    LimitExceededException: 'Too many tries. Wait a few minutes and try again.',
    TooManyRequestsException: 'Too many tries. Wait a few minutes and try again.',
    InvalidParameterException: msg.includes('email') ? 'Enter a valid email address.' : msg,
    EmptySignInUsername: 'Enter your email.',
    EmptySignInPassword: 'Enter your password.',
  };
  return map[name] ?? msg;
}

export type SignInResult = 'done' | 'confirm';

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const a = await lib();
  const r = await a.signIn({ username: email.trim().toLowerCase(), password });
  if (r.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
    await a.resendSignUpCode({ username: email.trim().toLowerCase() });
    return 'confirm';
  }
  if (!r.isSignedIn) throw new Error('Sign-in needs another step we do not support yet.');
  await refreshPlayer();
  return 'done';
}

export async function signUp(email: string, password: string, name: string) {
  const a = await lib();
  await a.signUp({
    username: email.trim().toLowerCase(), password,
    options: { userAttributes: { email: email.trim().toLowerCase(), ...(name.trim() ? { preferred_username: name.trim() } : {}) }, autoSignIn: true },
  });
}

/** Check the emailed code; signs the player in straight after. */
export async function confirmSignUp(email: string, code: string, password?: string) {
  const a = await lib();
  const r = await a.confirmSignUp({ username: email.trim().toLowerCase(), confirmationCode: code.trim() });
  if (r.nextStep.signUpStep === 'COMPLETE_AUTO_SIGN_IN') await a.autoSignIn();
  else if (password) await a.signIn({ username: email.trim().toLowerCase(), password });
  await refreshPlayer();
}

export async function resendCode(email: string) {
  const a = await lib();
  await a.resendSignUpCode({ username: email.trim().toLowerCase() });
}

/** Forgot password, step 1: email a one-time code. */
export async function sendResetCode(email: string) {
  const a = await lib();
  await a.resetPassword({ username: email.trim().toLowerCase() });
}

/** Forgot password, step 2: the code and the new password together (Cognito checks both at once). */
export async function setNewPassword(email: string, code: string, password: string) {
  const a = await lib();
  await a.confirmResetPassword({ username: email.trim().toLowerCase(), confirmationCode: code.trim(), newPassword: password });
}

/** Whether this site offers "Continue with Google". */
export async function googleAvailable() {
  const cfg = await authConfig();
  return !!cfg?.oauth?.providers?.includes('Google');
}

/** Off to Google's sign-in page; the player comes back to the landing page, signed in. */
export async function signInWithGoogle() {
  const a = await lib();
  await a.signInWithRedirect({ provider: 'Google' });
}

export async function signOut() {
  const a = await lib();
  await a.signOut();
  set(null);
}

/** Load the library ahead of time when the player shows interest (hovering the button), so the box opens instantly. */
export const warmUp = () => { lib().catch(() => {}); };
