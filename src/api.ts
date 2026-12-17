import type { StatusResponse } from '../shared/types';

export interface LoadedStatus {
  data: StatusResponse;
  demo: boolean;
}

let apiUrlPromise: Promise<string | null> | null = null;

/** The deployed API URL is written to /config.json at build time (see amplify.yml). */
export function apiUrl(): Promise<string | null> {
  if (new URLSearchParams(location.search).has('demo')) return Promise.resolve(null);
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return Promise.resolve(fromEnv.replace(/\/$/, ''));
  apiUrlPromise ??= fetch('/config.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((c) => (c?.apiUrl ? String(c.apiUrl).replace(/\/$/, '') : null))
    .catch(() => null);
  return apiUrlPromise;
}

export async function loadStatus(): Promise<LoadedStatus> {
  const base = await apiUrl();
  if (base) {
    const res = await fetch(`${base}/status`);
    if (!res.ok) throw new Error(`The air-quality service answered ${res.status}. Try again in a minute.`);
    return { data: await res.json(), demo: false };
  }
  const res = await fetch('/sample-status.json');
  if (!res.ok) throw new Error('No live service is configured and no sample data was found.');
  return { data: await res.json(), demo: true };
}

export async function subscribe(email: string, groundIds: string[], maxPm25: number): Promise<string> {
  const base = await apiUrl();
  if (!base) throw new Error('Alerts work once the app is deployed. This is demo data.');
  const res = await fetch(`${base}/subscribe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, groundIds, maxPm25 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Sign-up failed (${res.status}).`);
  return body.message ?? 'Check your inbox for a confirmation link.';
}
