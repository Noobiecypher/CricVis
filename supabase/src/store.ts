import { hourFloor, type AccuracySummary, type Actual, type Prediction } from '../../shared/accuracy.js';
import type { AlertState } from '../../shared/alerts.js';
import type { GroundStatus, StatusResponse } from '../../shared/types.js';

/**
 * Data access over Supabase's REST interface (plain fetch, so the functions stay small).
 *   kv:
 *     META / status      the whole answer for GET /status, built once per run
 *     META / accuracy    latest accuracy score
 *     META / alerts      alert de-duplication state
 *     META / cronKey     what the scheduled job sends to prove itself
 *     HIST / <run>       every ground's estimate at that run (3 days)
 *     PRED / <hour>      everything forecast in that hour, as { ground: [[lead, ours, model], …] } (12 days)
 *     ACT  / <hour>#<g>  nearest monitor's reading for that hour, as [pm25, station, km] (9 days)
 *     USER / <id>        a player's starred grounds
 *   alert_subs: alert email sign-ups
 */
export interface Sub { id: string; token: string; email: string; ground_ids: string[]; max_pm25: number; created_at: string; confirmed_at: string | null }
type Row = { pk: string; sk: string; data: unknown; expires_at?: string | null };
export type HistoryRow = Record<string, [number | null, number]>;

const PAGE = 1000;
const enc = encodeURIComponent;

export class Store {
  constructor(private base: string, private key: string, private http: typeof fetch = fetch) {}

  private async rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
    const res = await this.http(`${this.base}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.key,
        // New-style keys (sb_secret_…) go in apikey only; the older ones are also the bearer token.
        ...(this.key.startsWith('sb_') ? {} : { authorization: `Bearer ${this.key}` }),
        'content-type': 'application/json',
        ...(init.prefer ? { prefer: init.prefer } : {}),
      },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Database ${init.method ?? 'GET'} ${path.split('?')[0]}: ${res.status} ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  async get<T>(pk: string, sk: string): Promise<T | null> {
    const rows = await this.rest<{ data: T }[]>(`kv?select=data&pk=eq.${enc(pk)}&sk=eq.${enc(sk)}`);
    return rows[0]?.data ?? null;
  }

  async list<T>(pk: string, since: string): Promise<{ sk: string; data: T }[]> {
    const out: { sk: string; data: T }[] = [];
    for (;;) {
      const rows = await this.rest<{ sk: string; data: T }[]>(`kv?select=sk,data&pk=eq.${enc(pk)}&sk=gte.${enc(since)}&order=sk&limit=${PAGE}&offset=${out.length}`);
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }

  async put(rows: Row[]) {
    if (!rows.length) return;
    // Every row needs the same columns for a bulk write.
    const body = JSON.stringify(rows.map((r) => ({ expires_at: null, ...r })));
    await this.rest('kv?on_conflict=pk,sk', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body });
  }

  // --- Run data ---
  saveStatus(status: StatusResponse) { return this.put([{ pk: 'META', sk: 'status', data: status }]); }
  loadStatus() { return this.get<StatusResponse>('META', 'status'); }

  async saveHistory(statuses: GroundStatus[], now: Date) {
    const data: HistoryRow = Object.fromEntries(statuses.map((s) => [s.id, [s.estimate.pm25, s.estimate.confidence]]));
    await this.put([{ pk: 'HIST', sk: now.toISOString(), data, expires_at: inDays(now, 3) }]);
  }
  loadHistory(since: Date) { return this.list<HistoryRow>('HIST', since.toISOString()); }

  async savePredictions(preds: Prediction[], now: Date) {
    if (!preds.length) return;
    const data: Record<string, [number, number, number][]> = {};
    for (const p of preds) (data[p.groundId] ??= []).push([p.lead, p.pm25, p.model]);
    await this.put([{ pk: 'PRED', sk: new Date(hourFloor(now.getTime())).toISOString(), data, expires_at: inDays(now, 12) }]);
  }
  /** Forecasts for hours after `since`; they may have been made up to three days before it. */
  async loadPredictions(since: Date): Promise<Prediction[]> {
    const rows = await this.list<Record<string, [number, number, number][]>>('PRED', inDays(since, -3));
    return rows.flatMap(({ sk, data }) => Object.entries(data).flatMap(([groundId, list]) =>
      list.map(([lead, pm25, model]) => ({ groundId, lead, pm25, model, target: new Date(Date.parse(sk) + lead * 3.6e6).toISOString() }))));
  }

  saveActuals(actuals: Actual[], now: Date) {
    return this.put(actuals.map((a) => ({ pk: 'ACT', sk: `${a.hour}#${a.groundId}`, data: [a.pm25, a.stationId, a.km], expires_at: inDays(now, 9) })));
  }
  async loadActuals(since: Date) { 
    return (await this.list<[number, string, number]>('ACT', since.toISOString())).map(({ sk, data: [pm25, stationId, km] }): Actual => {
      const [hour, groundId] = sk.split('#');
      return { groundId, hour, pm25, stationId, km };
    });
  }

  saveAccuracy(s: AccuracySummary) { return this.put([{ pk: 'META', sk: 'accuracy', data: s }]); }
  loadAccuracy() { return this.get<AccuracySummary>('META', 'accuracy'); }

  async loadAlertState() { return new Map(((await this.get<AlertState[]>('META', 'alerts')) ?? []).map((a) => [a.groundId, a])); }
  saveAlertState(states: AlertState[]) { return this.put([{ pk: 'META', sk: 'alerts', data: states }]); }

  cronKey() { return this.get<string>('META', 'cronKey'); }

  // --- Players ---
  async loadFavourites(user: string) { return (await this.get<{ favourites: string[] }>('USER', user))?.favourites ?? []; }
  saveFavourites(user: string, favourites: string[]) { return this.put([{ pk: 'USER', sk: user, data: { favourites, updatedAt: new Date().toISOString() } }]); }

  // --- Alert sign-ups ---
  subsFor(email: string) { return this.rest<Sub[]>(`alert_subs?select=*&email=eq.${enc(email)}&order=created_at`); }
  confirmedSubs() { return this.rest<Sub[]>('alert_subs?select=*&confirmed_at=not.is.null&limit=1000'); }
  async pendingSince(since: Date) { return (await this.rest<unknown[]>(`alert_subs?select=id&confirmed_at=is.null&created_at=gte.${enc(since.toISOString())}&limit=200`)).length; }
  async addSub(s: Pick<Sub, 'email' | 'ground_ids' | 'max_pm25' | 'confirmed_at'>): Promise<Sub> {
    return (await this.rest<Sub[]>('alert_subs', { method: 'POST', prefer: 'return=representation', body: JSON.stringify(s) }))[0];
  }
  /** Change a sign-up; null if there is none matching (so a player can only reach their own). */
  async updateSub(match: { id?: string; email?: string; token?: string }, patch: Partial<Sub>): Promise<Sub | null> {
    return (await this.rest<Sub[]>(`alert_subs?${where(match)}`, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify(patch) }))[0] ?? null;
  }
  async removeSub(match: { id?: string; email?: string; token?: string }): Promise<boolean> {
    return (await this.rest<Sub[]>(`alert_subs?${where(match)}`, { method: 'DELETE', prefer: 'return=representation' })).length > 0;
  }
}

const inDays = (now: Date, d: number) => new Date(now.getTime() + d * 864e5).toISOString();

function where(match: Record<string, string | undefined>): string {
  const parts = Object.entries(match).filter(([, v]) => v != null).map(([k, v]) => `${k}=eq.${enc(v!)}`);
  if (!parts.length) throw new Error('Refusing to change every row');
  return parts.join('&');
}
