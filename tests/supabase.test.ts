import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actualsAt, predictionsAt } from '../shared/accuracy';
import { GROUNDS } from '../shared/grounds';
import sample from '../public/sample-status.json';
import { makeApi } from '../supabase/src/api';
import { ingest, messagesFor } from '../supabase/src/ingest';
import type { Mail } from '../supabase/src/mail';
import { Store } from '../supabase/src/store';
import type { GroundStatus, StationReading } from '../shared/types';

/** A small stand-in for Supabase's table interface: just the filters the store uses. */
function fakeDb() {
  const tables: Record<string, Record<string, any>[]> = { kv: [], alert_subs: [] };
  const http = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const t = url.pathname.split('/').pop()!;
    const q = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k));
    const match = (r: Record<string, any>) => q.every(([k, v]) =>
      v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('gte.') ? String(r[k]) >= v.slice(4) : v === 'is.null' ? r[k] == null : r[k] != null);
    const method = init.method ?? 'GET';
    const hit = tables[t].filter(match);
    let out: unknown = hit;
    if (method === 'GET') {
      const off = Number(url.searchParams.get('offset') ?? 0);
      out = [...hit].sort((a, b) => (a.sk ?? a.created_at) < (b.sk ?? b.created_at) ? -1 : 1).slice(off, off + Number(url.searchParams.get('limit') ?? 1000));
    }
    if (method === 'DELETE') tables[t] = tables[t].filter((r) => !match(r));
    if (method === 'PATCH') hit.forEach((r) => Object.assign(r, JSON.parse(String(init.body))));
    if (method === 'POST') {
      const rows = [JSON.parse(String(init.body))].flat();
      if (t === 'kv') for (const r of rows) tables.kv = [...tables.kv.filter((x) => x.pk !== r.pk || x.sk !== r.sk), r];
      else out = rows.map((r) => { const s = { id: crypto.randomUUID(), token: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }; tables[t].push(s); return s; });
    }
    return new Response(JSON.stringify(out));
  }) as unknown as typeof fetch;
  return { tables, http };
}

const statuses = sample.grounds as unknown as GroundStatus[];
const stations = sample.stations as unknown as StationReading[];
const A = GROUNDS[0].id, B = GROUNDS[1].id;
const site = 'https://example.test/';
let db: ReturnType<typeof fakeDb>, store: Store, mails: Mail[], api: (r: Request) => Promise<Response>;

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  db = fakeDb(); store = new Store('https://db.test', 'sb_secret_x', db.http); mails = [];
  api = makeApi({
    store, site, auth: { url: 'https://db.test/auth/v1', key: 'pub' }, send: async (m) => { mails.push(m); },
    playerFrom: async (t) => (t === 'ann' ? { id: 'u1', email: 'ann@x.in' } : t === 'bob' ? { id: 'u2', email: 'bob@x.in' } : null),
  });
});
const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await api(new Request(`https://p.supabase.co/functions/v1/api${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: token ? { authorization: `Bearer ${token}` } : {} }));
  return { status: r.status, body: await r.json() as any };
};

describe('alert sign-ups', () => {
  it('needs the emailed link when signed out, and the stop link ends it', async () => {
    expect((await call('POST', '/subscribe', { email: 'Ann@x.in', groundIds: [A], maxPm25: 90 })).status).toBe(200);
    expect(await store.confirmedSubs()).toHaveLength(0);
    const token = mails[0].text.match(/confirm-alert=(\S+)/)![1];
    expect((await call('POST', '/alerts/confirm', { token })).status).toBe(200);
    expect((await store.confirmedSubs())[0].email).toBe('ann@x.in');
    await call('POST', '/alerts/stop', { token });
    expect(db.tables.alert_subs).toHaveLength(0);
  });

  it("skips the link only for the signed-in player's own address", async () => {
    await call('POST', '/subscribe', { email: 'ann@x.in', groundIds: [A], maxPm25: 90 }, 'ann');
    await call('POST', '/subscribe', { email: 'bob@x.in', groundIds: [A], maxPm25: 90 }, 'ann');
    expect((await store.confirmedSubs()).map((s) => s.email)).toEqual(['ann@x.in']);
    expect(mails.map((m) => m.to)).toEqual(['bob@x.in']);
  });

  it('refuses bad input and more than five per address', async () => {
    expect((await call('POST', '/subscribe', { email: 'nope', groundIds: [A] })).status).toBe(400);
    expect((await call('POST', '/subscribe', { email: 'ann@x.in', groundIds: ['mars'] })).status).toBe(400);
    for (let i = 0; i < 5; i++) await call('POST', '/subscribe', { email: 'ann@x.in', groundIds: [A] }, 'ann');
    expect((await call('POST', '/subscribe', { email: 'ann@x.in', groundIds: [A] }, 'ann')).status).toBe(429);
  });
});

describe("a player's account", () => {
  it('keeps stars per player and needs sign-in', async () => {
    expect((await call('GET', '/me')).status).toBe(401);
    expect((await call('PUT', '/me/favourites', { favourites: [B, 'mars', B] }, 'ann')).body.favourites).toEqual([B]);
    expect((await call('GET', '/me', undefined, 'ann')).body.favourites).toEqual([B]);
    expect((await call('GET', '/me', undefined, 'bob')).body.favourites).toEqual([]);
  });

  it("can't see, change or stop someone else's alert", async () => {
    await call('POST', '/subscribe', { email: 'ann@x.in', groundIds: [A], maxPm25: 90 }, 'ann');
    const { id } = (await call('GET', '/me/alerts', undefined, 'ann')).body.alerts[0];
    expect((await call('GET', '/me/alerts', undefined, 'bob')).body.alerts).toEqual([]);
    expect((await call('PUT', `/me/alerts/${id}`, { groundIds: [B], maxPm25: 60 }, 'bob')).status).toBe(404);
    expect((await call('DELETE', `/me/alerts/${id}`, undefined, 'bob')).status).toBe(404);
    expect((await call('PUT', `/me/alerts/${id}`, { groundIds: [B], maxPm25: 60 }, 'ann')).body).toEqual({ id, status: 'active', groundIds: [B], maxPm25: 60 });
    expect((await call('DELETE', `/me/alerts/${id}`, undefined, 'ann')).status).toBe(200);
  });
});

describe('a run', () => {
  const now = new Date(sample.generatedAt);
  const at = (min: number) => { const d = new Date(now); d.setUTCMinutes(min, 0, 0); return d; };
  const gather = (ok = true) => async () => ({ stations: ok ? stations : [], statuses, openaqOk: ok, modelOk: ok, weatherOk: ok });

  it('publishes a status the site can read, with history, and stores accuracy rows that read back unchanged', async () => {
    expect((await call('GET', '/status')).status).toBe(503);
    await ingest({ store, openaqKey: 'k', site, send: null, now: at(1), gather: gather() });
    const s = (await call('GET', '/status')).body;
    expect(s.grounds).toHaveLength(statuses.length);
    expect(s.history[A]).toEqual([{ time: at(1).toISOString(), pm25: statuses.find((g) => g.id === A)!.estimate.pm25, confidence: statuses.find((g) => g.id === A)!.estimate.confidence }]);
    const key = (p: { groundId: string }) => JSON.stringify(Object.entries(p).sort());
    const since = new Date(now.getTime() - 864e5);
    expect((await store.loadPredictions(since)).map(key).sort()).toEqual(predictionsAt(statuses, at(1)).map(key).sort());
    expect((await store.loadActuals(since)).map(key).sort()).toEqual(actualsAt(GROUNDS, stations, at(1)).map(key).sort());
  });

  it('keeps the last good data when both sources fail', async () => {
    await expect(ingest({ store, openaqKey: 'k', site, send: null, now, gather: gather(false) })).rejects.toThrow();
    expect(db.tables.kv).toHaveLength(0);
  });

  it('only picks messages for the chosen grounds and level', () => {
    const m = [{ groundId: A, pm25: 80, subject: '', body: '' }, { groundId: B, pm25: 80, subject: '', body: '' }];
    expect(messagesFor({ ground_ids: [A], max_pm25: 90 }, m)).toHaveLength(1);
    expect(messagesFor({ ground_ids: [A], max_pm25: 60 }, m)).toHaveLength(0);
  });

  it('emails a clear ground once, not again on the next run', async () => {
    await store.addSub({ email: 'ann@x.in', ground_ids: [A], max_pm25: 120, confirmed_at: now.toISOString() });
    const clear = statuses.map((g) => ({ ...g, cautiousPm25: 50, estimate: { ...g.estimate, confidence: 0.9 } }));
    const noon = new Date('2026-12-19T06:20:00Z'); // 11:50 am in Delhi, inside practice hours
    const run = (t: Date) => ingest({ store, openaqKey: 'k', site, send: async (m) => { mails.push(m); }, now: t, gather: async () => ({ stations, statuses: clear, openaqOk: true, modelOk: true, weatherOk: true }) });
    await run(noon); await run(new Date(noon.getTime() + 9e5));
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain('stop-alert=');
  });
});
