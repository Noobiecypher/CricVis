import { SNSClient, SubscribeCommand } from '@aws-sdk/client-sns';
import type { LambdaFunctionURLEvent, LambdaFunctionURLResult } from 'aws-lambda';
import { GROUNDS } from '../../../shared/grounds.js';
import { formatWindowIST, rankStatuses, recommend } from '../../../shared/pipeline.js';
import type { StatusResponse } from '../../../shared/types.js';
import { loadGrounds, loadHistory, loadMeta, loadStations } from '../../lib/store.js';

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
    if (method === 'GET' && (path === '/status' || path === '/')) return json(200, await status(), 60);
    if (method === 'POST' && path === '/subscribe') return await subscribe(event);
    return json(404, { error: 'Not found' });
  } catch (err) {
    console.error(err);
    return json(500, { error: 'Internal error' });
  }
};

async function status(): Promise<StatusResponse> {
  const now = new Date();
  const since = new Date(now.getTime() - 24 * 3.6e6);
  const [grounds, stations, meta, ...hist] = await Promise.all([
    loadGrounds(), loadStations(), loadMeta(), ...GROUNDS.map((g) => loadHistory(g.id, since)),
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
      FilterPolicy: JSON.stringify({ type: ['clear-now'], groundId: groundIds, pm25: [{ numeric: ['<=', maxPm25] }] }),
    },
  }));
  return json(200, { ok: true, message: `Check ${email} for a confirmation link from AWS.` });
}
