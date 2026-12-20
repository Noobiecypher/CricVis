import type { StatusResponse } from '../shared/types';
import { HOME } from './paths';
import { fromServer, t } from './i18n';

export interface LoadedStatus {
  data: StatusResponse;
  demo: boolean;
}

let apiUrlPromise: Promise<string | null> | null = null;

/** The API's address: built in (VITE_API_URL), or from config.json (see scripts/write-config.mjs). */
export function apiUrl(): Promise<string | null> {
  if (new URLSearchParams(location.search).has('demo')) return Promise.resolve(null);
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return Promise.resolve(fromEnv.replace(/\/$/, ''));
  apiUrlPromise ??= fetch(`${HOME}config.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((c) => (c?.apiUrl ? String(c.apiUrl).replace(/\/$/, '') : null))
    .catch(() => null);
  return apiUrlPromise;
}

const CACHE_KEY = 'cav-status-v1';
const CACHE_MAX_AGE = 3 * 3.6e6;

/** The last answer this browser saw, if it is under 3 hours old, so a returning visitor sees data at once. */
export function cachedStatus(): LoadedStatus | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as StatusResponse;
    if (Date.now() - Date.parse(data.generatedAt) > CACHE_MAX_AGE) return null;
    return { data, demo: false };
  } catch {
    return null;
  }
}

let early: Promise<LoadedStatus> | null = null;
/** Start the request as the page script loads, before React has rendered anything. */
export function prefetchStatus() {
  early ??= fetchStatus();
  early.catch(() => {});
}

export function loadStatus(): Promise<LoadedStatus> {
  if (early) { const p = early; early = null; return p; }
  return fetchStatus();
}

async function fetchStatus(): Promise<LoadedStatus> {
  const base = await apiUrl();
  if (base) {
    const res = await fetch(`${base}/status`);
    if (!res.ok) throw new Error(t('The air-quality service answered {code}. Try again in a minute.', { code: res.status }));
    const text = await res.text();
    try { localStorage.setItem(CACHE_KEY, text); } catch { /* storage full or blocked: fine */ }
    return { data: JSON.parse(text), demo: false };
  }
  const res = await fetch(`${HOME}sample-status.json`);
  if (!res.ok) throw new Error(t('No live service is configured and no sample data was found.'));
  return { data: await res.json(), demo: true };
}

export async function subscribe(email: string, groundIds: string[], maxPm25: number, token: string | null): Promise<string> {
  const base = await apiUrl();
  if (!base) throw new Error(t('Alerts work once the app is deployed. This is demo data.'));
  const res = await fetch(`${base}/subscribe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ email, groundIds, maxPm25 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ? fromServer(body.error) : t('Sign-up failed ({code}).', { code: res.status }));
  return body.message ? fromServer(body.message) : t('Check your inbox for a confirmation link.');
}

/** Finish what a link in one of our emails started: turn the alerts on, or stop them. */
export async function alertLink(action: 'confirm' | 'stop', token: string): Promise<string> {
  const base = await apiUrl();
  if (!base) throw new Error(t('The alert service is not connected.'));
  const res = await fetch(`${base}/alerts/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ? fromServer(body.error) : t("That didn't work ({code}). Try again.", { code: res.status }));
  return fromServer(body.message);
}
