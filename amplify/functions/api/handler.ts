import { gzipSync } from 'node:zlib';
import { SNSClient, SubscribeCommand } from '@aws-sdk/client-sns';
import type { LambdaFunctionURLEvent, LambdaFunctionURLResult } from 'aws-lambda';
import { GROUNDS } from '../../../shared/grounds.js';
import { formatWindowIST, rankStatuses, recommend } from '../../../shared/pipeline.js';
import type { StatusResponse } from '../../../shared/types.js';
import { deleteAlert, getProfile, HttpError, listAlerts, playerFrom, policyFor, putFavourites, updateAlert } from './account.js';
import { loadAccuracy, loadGrounds, loadHistory, loadMeta, loadStations } from '../../lib/store.js';

const sns = new SNSClient({});
const json = (statusCode: number, body: unknown, maxAge = 0): LambdaFunctionURLResult => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' },
  body: JSON.stringify(body),
});

export const handler = async (event: LambdaFunctionURLEvent): Promise<LambdaFunctionURLResult> => {
  const method = event.requestContext.http.method;
  const path = event.rawPath.replace(/\/+$/, '') || '/';
  try {
    if (method === 'GET' && (path === '/status' || path === '/')) return await cachedStatus(event);
    if (method === 'POST' && path === '/subscribe') return await subscribe(event);
    // Public sign-in settings (pool and app client ids are not secrets), so the site needs no build-time config.
    if (method === 'GET' && path === '/config') {
      const { USER_POOL_ID: userPoolId, USER_POOL_CLIENT_ID: userPoolClientId, AWS_REGION: region, OAUTH_DOMAIN: domain } = process.env;
      const oauth = domain ? { domain, providers: ['Google'] } : null;
      return json(200, { auth: userPoolId && userPoolClientId ? { region, userPoolId, userPoolClientId, oauth } : null }, 300);
    }
    // Signed-in player: starred grounds and their own alert emails.
    if (path === '/me' || path.startsWith('/me/')) {
      const p = await playerFrom(event);
      if (method === 'GET' && path === '/me') return json(200, { email: p.email, ...(await getProfile(p)) });
      if (method === 'PUT' && path === '/me/favourites') return json(200, await putFavourites(p, event));
      if (method === 'GET' && path === '/me/alerts') return json(200, { alerts: await listAlerts(p) });
      const m = path.match(/^\/me\/alerts\/(.+)$/);
      if (m && method === 'PUT') return json(200, await updateAlert(p, decodeURIComponent(m[1]), event));
      if (m && method === 'DELETE') return json(200, await deleteAlert(p, decodeURIComponent(m[1])));
    }
    return json(404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    console.error(err);
    return json(500, { error: 'Internal error' });
  }
};

/**
 * The status changes once every 15 minutes, so a warm instance keeps the built answer for a minute
 * instead of reading every ground's history again, and sends it gzipped (about a seventh of the size).
 */
let cache: { at: number; body: string; gz: string } | null = null;
async function cachedStatus(event: LambdaFunctionURLEvent): Promise<LambdaFunctionURLResult> {
  if (!cache || Date.now() - cache.at > 60_000) {
    const body = JSON.stringify(await status());
    cache = { at: Date.now(), body, gz: gzipSync(body).toString('base64') };
  }
  const headers = { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', vary: 'accept-encoding' };
  const accepts = (event.headers?.['accept-encoding'] ?? '').includes('gzip');
  return accepts
    ? { statusCode: 200, headers: { ...headers, 'content-encoding': 'gzip' }, body: cache.gz, isBase64Encoded: true }
    : { statusCode: 200, headers, body: cache.body };
}

async function status(): Promise<StatusResponse> {
  const now = new Date();
  const since = new Date(now.getTime() - 24 * 3.6e6);
  const [grounds, stations, meta, accuracy, ...hist] = await Promise.all([
    loadGrounds(), loadStations(), loadMeta(), loadAccuracy().catch(() => null), ...GROUNDS.map((g) => loadHistory(g.id, since)),
  ]);
  const known = new Set(GROUNDS.map((g) => g.id));
  const current = grounds.filter((g) => known.has(g.id));
  rankStatuses(current);
  const fresh = stations.filter((s) => now.getTime() - new Date(s.observedAt).getTime() < 24 * 3.6e6);
  return {
    generatedAt: now.toISOString(),
    lastRunAt: meta?.at ?? null,
    grounds: current,
    stations: fresh,
    history: Object.fromEntries(GROUNDS.map((g, i) => [g.id, hist[i]])),
    recommendation: recommend(current, (w) => formatWindowIST(w, now)),
    accuracy,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function subscribe(event: LambdaFunctionURLEvent): Promise<LambdaFunctionURLResult> {
  const topicArn = process.env.ALERT_TOPIC_ARN;
  if (!topicArn) return json(503, { error: 'Alerts are not configured' });
  let body: { email?: string; groundIds?: string[]; maxPm25?: number };
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'Body must be JSON' });
  }
  const email = (body.email ?? '').trim().toLowerCase();
  const valid = new Set(GROUNDS.map((g) => g.id));
  const groundIds = (body.groundIds ?? []).filter((id) => valid.has(id));
  const maxPm25 = Math.round(Number(body.maxPm25 ?? 90));
  if (!EMAIL.test(email) || email.length > 254) return json(400, { error: 'Enter a valid email address' });
  if (!groundIds.length) return json(400, { error: 'Pick at least one ground' });
  if (!(maxPm25 >= 15 && maxPm25 <= 250)) return json(400, { error: 'Threshold must be between 15 and 250 µg/m³' });

  // SNS does the delivery and the double opt-in: the captain gets a confirm link first.
  await sns.send(new SubscribeCommand({
    TopicArn: topicArn,
    Protocol: 'email',
    Endpoint: email,
    ReturnSubscriptionArn: true,
    Attributes: {
      FilterPolicyScope: 'MessageAttributes',
      FilterPolicy: policyFor(groundIds, maxPm25),
    },
  }));
  return json(200, { ok: true, message: `Check ${email} for a confirmation link from AWS.` });
}
