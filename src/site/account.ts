/**
 * What signing in unlocks, kept on the server so it follows the player across devices:
 * starred grounds (pinned to the top everywhere) and their own alert emails.
 */
import { useSyncExternalStore } from 'react';
import { apiUrl } from '../api';
import { fromServer, t } from '../i18n';
import { askToSignIn, currentPlayer, idToken, onPlayer } from './auth';

export async function accountFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const [base, token] = await Promise.all([apiUrl(), idToken()]);
  if (!base) throw new Error(t('Accounts work once the app is deployed.'));
  if (!token) throw new Error(t('Sign in first.'));
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), authorization: `Bearer ${token}`, ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ? fromServer(body.error) : t('Request failed ({code}).', { code: res.status }));
  return body as T;
}

// --- Starred grounds -------------------------------------------------------------------------------------------

let favs: string[] = [];
let loadedFor: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const setFavs = (f: string[]) => { favs = f; emit(); };

/** Bumped on every local star/unstar, so a load that started before it can't undo it. */
let edits = 0;
let pendingSaves = 0;

async function loadFavourites() {
  const p = currentPlayer();
  if (!p) { loadedFor = null; setFavs([]); return; }
  loadedFor = p.email;
  const at = edits;
  try {
    const r = await accountFetch<{ favourites: string[] }>('/me');
    if (edits === at && !pendingSaves) setFavs(r.favourites);
  } catch { loadedFor = null; /* keep what we have; try again next time */ }
}

// Follow the signed-in player, and pick up changes made on another device when the tab comes back.
onPlayer(() => { const p = currentPlayer(); if ((p?.email ?? null) !== loadedFor) loadFavourites(); });
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && currentPlayer()) loadFavourites(); });
}

let saving: Promise<unknown> = Promise.resolve();
export function toggleFavourite(id: string) {
  if (!currentPlayer()) { askToSignIn(t('Sign in to star grounds. Your stars are pinned to the top and follow you to every device.')); return; }
  const before = favs;
  const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
  edits++; pendingSaves++;
  setFavs(next);
  // Saves go one after another, each with the whole list, so the last tap always wins.
  saving = saving.then(() => accountFetch<{ favourites: string[] }>('/me/favourites', { method: 'PUT', body: JSON.stringify({ favourites: next }) })
    .catch(() => { if (favs === next) setFavs(before); })
    .finally(() => { pendingSaves--; }));
}

const snap = () => favs;
const sub = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export function useFavourites(): string[] {
  return useSyncExternalStore(sub, snap);
}

/** Starred grounds first (in their existing order), then the rest. */
export function pinFavourites<T extends { id: string }>(list: T[], favourites: string[]): T[] {
  if (!favourites.length) return list;
  const set = new Set(favourites);
  return [...list.filter((g) => set.has(g.id)), ...list.filter((g) => !set.has(g.id))];
}

// --- Alert emails ----------------------------------------------------------------------------------------------

export interface MyAlert { id: string | null; status: 'active' | 'pending'; groundIds: string[]; maxPm25: number | null }

export const listMyAlerts = () => accountFetch<{ alerts: MyAlert[] }>('/me/alerts').then((r) => r.alerts);
export const updateMyAlert = (id: string, groundIds: string[], maxPm25: number) =>
  accountFetch<MyAlert>(`/me/alerts/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ groundIds, maxPm25 }) });
export const deleteMyAlert = (id: string) => accountFetch(`/me/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' });
