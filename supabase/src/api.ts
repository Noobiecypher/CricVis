import { GROUNDS } from '../../shared/grounds.js';
import { confirmMail, type SendMail } from './mail.js';
import type { Store, Sub } from './store.js';

export interface Player { id: string; email: string }
export interface ApiDeps {
  store: Store;
  /** Public sign-in settings the site needs. */
  auth: { url: string; key: string; googleClientId?: string };
  site: string;
  send: SendMail | null;
  /** The signed-in player behind a token, or null. Only confirmed emails count. */
  playerFrom: (token: string) => Promise<Player | null>;
}

class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

const VALID = new Map(GROUNDS.map((g) => [g.id, g.name]));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_ALERTS = 5;
/** Confirmation emails go out through a personal mailbox, so strangers can only trigger a few a day. */
const MAX_PENDING_A_DAY = 40;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, apikey',
  'access-control-max-age': '3600',
};
const json = (status: number, body: unknown, maxAge = 0) => new Response(JSON.stringify(body), {
  status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
});

async function readBody(req: Request): Promise<Record<string, unknown>> {
  try { const b = await req.json(); if (b && typeof b === 'object') return b; } catch { /* below */ }
  throw new HttpError(400, 'Body must be JSON');
}

/** Grounds and level from a request, checked. */
function choice(b: Record<string, unknown>) {
  const ground_ids = [...new Set((Array.isArray(b.groundIds) ? b.groundIds : []).filter((id): id is string => VALID.has(id as string)))];
  const max_pm25 = Math.round(Number(b.maxPm25 ?? 90));
  if (!ground_ids.length) throw new HttpError(400, 'Pick at least one ground');
  if (!(max_pm25 >= 15 && max_pm25 <= 250)) throw new HttpError(400, 'Threshold must be between 15 and 250 µg/m³');
  return { ground_ids, max_pm25 };
}

const view = (s: Sub) => ({ id: s.id, status: s.confirmed_at ? 'active' : 'pending', groundIds: s.ground_ids, maxPm25: s.max_pm25 });
const names = (ids: string[]) => ids.map((id) => VALID.get(id) ?? id).join(', ');

export function makeApi(d: ApiDeps) {
  let cache: { at: number; until: number; body: string } | null = null;

  async function status(req: Request) {
    // Data changes every 15 minutes, so a warm function reads the database again only once a new run is due.
    if (!cache || (Date.now() > cache.until && Date.now() - cache.at > 60_000)) {
      const s = await d.store.loadStatus();
      if (!s) throw new HttpError(503, 'The first readings are still being collected. Try again in a few minutes.');
      cache = { at: Date.now(), until: Date.parse(s.lastRunAt ?? '') + 16 * 60_000 || 0, body: JSON.stringify(s) };
    }
    const headers = { ...CORS, 'content-type': 'application/json', 'cache-control': 'public, max-age=60', vary: 'accept-encoding' };
    if (!(req.headers.get('accept-encoding') ?? '').includes('gzip')) return new Response(cache.body, { headers });
    const zipped = new Blob([cache.body]).stream().pipeThrough(new CompressionStream('gzip')); // about a seventh of the size
    return new Response(zipped, { headers: { ...headers, 'content-encoding': 'gzip' } });
  }

  const player = async (req: Request) => {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    return token ? d.playerFrom(token) : null;
  };

  async function subscribe(req: Request) {
    const b = await readBody(req);
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address');
    const c = choice(b);
    if (!d.send) throw new HttpError(503, 'Alert emails are not set up yet');
    if ((await d.store.subsFor(email)).length >= MAX_ALERTS) throw new HttpError(429, `That address already has ${MAX_ALERTS} alerts. Sign in to change or remove one.`);
    // Signed in with this very address: it is already proven, so no confirmation email is needed.
    if ((await player(req))?.email === email) {
      await d.store.addSub({ email, ...c, confirmed_at: new Date().toISOString() });
      return json(200, { ok: true, message: `Alerts are on for ${email}.` });
    }
    if ((await d.store.pendingSince(new Date(Date.now() - 864e5))) >= MAX_PENDING_A_DAY) throw new HttpError(429, 'Too many sign-ups today. Sign in first, or try again tomorrow.');
    const sub = await d.store.addSub({ email, ...c, confirmed_at: null });
    try { await d.send(confirmMail(d.site, sub, names(c.ground_ids))); } catch (err) {
      console.error('confirmation email failed', (err as Error).message);
      await d.store.removeSub({ id: sub.id });
      throw new HttpError(502, "We couldn't send the confirmation email. Check the address and try again.");
    }
    return json(200, { ok: true, message: `Check ${email} for a link to confirm your alerts.` });
  }

  async function route(req: Request) {
    const path = new URL(req.url).pathname.replace(/^(\/functions\/v1)?\/api(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    const { method } = req;
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (method === 'GET' && (path === '/status' || path === '/')) return status(req);
    if (method === 'GET' && path === '/config') return json(200, { auth: d.auth }, 300);
    if (method === 'POST' && path === '/subscribe') return subscribe(req);

    // From the links in our emails.
    if (method === 'POST' && (path === '/alerts/confirm' || path === '/alerts/stop')) {
      const token = String((await readBody(req)).token ?? '');
      if (!UUID.test(token)) throw new HttpError(400, 'That link is incomplete.');
      if (path === '/alerts/stop') {
        await d.store.removeSub({ token }); // already gone is fine too
        return json(200, { ok: true, message: 'Those alert emails are stopped.' });
      }
      const sub = await d.store.updateSub({ token }, { confirmed_at: new Date().toISOString() });
      if (!sub) throw new HttpError(404, 'That link has expired. Sign up for alerts again.');
      return json(200, { ok: true, message: `Alerts are on for ${names(sub.ground_ids)}.` });
    }

    // A signed-in player's stars and alerts.
    if (path === '/me' || path.startsWith('/me/')) {
      const p = await player(req);
      if (!p) throw new HttpError(401, 'Sign in again to continue.');
      if (method === 'GET' && path === '/me') return json(200, { email: p.email, favourites: await d.store.loadFavourites(p.id) });
      if (method === 'PUT' && path === '/me/favourites') {
        const { favourites } = await readBody(req);
        if (!Array.isArray(favourites)) throw new HttpError(400, 'favourites must be a list');
        const clean = [...new Set(favourites.filter((x): x is string => VALID.has(x)))];
        await d.store.saveFavourites(p.id, clean);
        return json(200, { favourites: clean });
      }
      if (method === 'GET' && path === '/me/alerts') return json(200, { alerts: (await d.store.subsFor(p.email)).map(view) });
      const id = path.match(/^\/me\/alerts\/([^/]+)$/)?.[1];
      if (id && (method === 'PUT' || method === 'DELETE')) {
        const mine = { id, email: p.email };
        if (!UUID.test(id)) throw new HttpError(404, 'No such alert');
        if (method === 'DELETE') { if (!(await d.store.removeSub(mine))) throw new HttpError(404, 'No such alert'); return json(200, { ok: true }); }
        const sub = await d.store.updateSub(mine, choice(await readBody(req)));
        if (!sub) throw new HttpError(404, 'No such alert');
        return json(200, view(sub));
      }
    }
    throw new HttpError(404, 'Not found');
  }

  return async (req: Request): Promise<Response> => {
    try { return await route(req); } catch (err) {
      if (err instanceof HttpError) return json(err.status, { error: err.message });
      console.error(err);
      return json(500, { error: 'Something went wrong. Try again in a minute.' });
    }
  };
}
