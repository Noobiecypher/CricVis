import {
  GetSubscriptionAttributesCommand, ListSubscriptionsByTopicCommand, SetSubscriptionAttributesCommand, SNSClient, UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { LambdaFunctionURLEvent } from 'aws-lambda';
import { GROUNDS } from '../../../shared/grounds.js';
import { loadProfile, saveFavourites } from '../../lib/store.js';

const sns = new SNSClient({});
const VALID = new Set(GROUNDS.map((g) => g.id));

export interface Player { sub: string; email: string }
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

let verifier: ReturnType<typeof CognitoJwtVerifier.create<{ userPoolId: string; tokenUse: 'id'; clientId: string }>> | null = null;

/** The signed-in player, from the Cognito ID token in "Authorization: Bearer …". Only verified emails count. */
export async function playerFrom(event: LambdaFunctionURLEvent): Promise<Player> {
  const { USER_POOL_ID, USER_POOL_CLIENT_ID } = process.env;
  if (!USER_POOL_ID || !USER_POOL_CLIENT_ID) throw new HttpError(503, 'Accounts are not set up');
  const header = event.headers?.authorization ?? event.headers?.Authorization ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Sign in first');
  verifier ??= CognitoJwtVerifier.create({ userPoolId: USER_POOL_ID, tokenUse: 'id', clientId: USER_POOL_CLIENT_ID });
  let claims: Record<string, unknown>;
  try { claims = await verifier.verify(token); } catch { throw new HttpError(401, 'Your sign-in has expired. Sign in again.'); }
  const email = String(claims.email ?? '').toLowerCase();
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  if (!email || !verified) throw new HttpError(403, 'Confirm your email address first');
  return { sub: String(claims.sub), email };
}

const body = <T>(event: LambdaFunctionURLEvent): T => {
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
    return JSON.parse(raw || '{}') as T;
  } catch { throw new HttpError(400, 'Body must be JSON'); }
};

// --- Starred grounds -------------------------------------------------------------------------------------------

export const getProfile = (p: Player) => loadProfile(p.sub);

export async function putFavourites(p: Player, event: LambdaFunctionURLEvent) {
  const { favourites } = body<{ favourites?: unknown }>(event);
  if (!Array.isArray(favourites)) throw new HttpError(400, 'favourites must be a list');
  const clean = [...new Set(favourites.filter((x): x is string => typeof x === 'string' && VALID.has(x)))];
  return saveFavourites(p.sub, clean);
}

// --- Alert emails (SNS subscriptions to the alert topic for the player's own email) -------------------------------

export interface AlertSub { id: string | null; status: 'active' | 'pending'; groundIds: string[]; maxPm25: number | null }

const topic = () => {
  const arn = process.env.ALERT_TOPIC_ARN;
  if (!arn) throw new HttpError(503, 'Alerts are not configured');
  return arn;
};

function readPolicy(raw: string | undefined): { groundIds: string[]; maxPm25: number | null } {
  try {
    const p = JSON.parse(raw ?? '{}') as { groundId?: string[]; pm25?: { numeric?: [string, number] }[] };
    return { groundIds: (p.groundId ?? []).filter((id) => VALID.has(id)), maxPm25: p.pm25?.[0]?.numeric?.[1] ?? null };
  } catch { return { groundIds: [], maxPm25: null }; }
}

export const policyFor = (groundIds: string[], maxPm25: number) =>
  JSON.stringify({ type: ['clear-now'], groundId: groundIds, pm25: [{ numeric: ['<=', maxPm25] }] });

export async function listAlerts(p: Player): Promise<AlertSub[]> {
  const mine: { arn: string }[] = [];
  let next: string | undefined;
  do {
    const r = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn: topic(), NextToken: next }));
    for (const s of r.Subscriptions ?? []) {
      if (s.Protocol === 'email' && s.Endpoint?.toLowerCase() === p.email && s.SubscriptionArn) mine.push({ arn: s.SubscriptionArn });
    }
    next = r.NextToken;
  } while (next);
  return Promise.all(mine.map(async ({ arn }) => {
    // Not yet confirmed from the email: SNS gives no id to change it by until then.
    if (!arn.startsWith('arn:')) return { id: null, status: 'pending' as const, groundIds: [], maxPm25: null };
    const a = await sns.send(new GetSubscriptionAttributesCommand({ SubscriptionArn: arn }));
    return { id: arn, status: 'active' as const, ...readPolicy(a.Attributes?.FilterPolicy) };
  }));
}

/** Only a subscription on our topic for the player's own email can be changed or removed. */
async function ownedBy(p: Player, arn: string) {
  if (!arn.startsWith(`${topic()}:`)) throw new HttpError(404, 'No such alert');
  const a = await sns.send(new GetSubscriptionAttributesCommand({ SubscriptionArn: arn })).catch(() => null);
  if (a?.Attributes?.Endpoint?.toLowerCase() !== p.email) throw new HttpError(404, 'No such alert');
}

export async function updateAlert(p: Player, arn: string, event: LambdaFunctionURLEvent) {
  await ownedBy(p, arn);
  const b = body<{ groundIds?: string[]; maxPm25?: number }>(event);
  const groundIds = [...new Set((b.groundIds ?? []).filter((id) => VALID.has(id)))];
  const maxPm25 = Math.round(Number(b.maxPm25));
  if (!groundIds.length) throw new HttpError(400, 'Pick at least one ground');
  if (!(maxPm25 >= 15 && maxPm25 <= 250)) throw new HttpError(400, 'Threshold must be between 15 and 250 µg/m³');
  await sns.send(new SetSubscriptionAttributesCommand({ SubscriptionArn: arn, AttributeName: 'FilterPolicy', AttributeValue: policyFor(groundIds, maxPm25) }));
  return { id: arn, status: 'active', groundIds, maxPm25 };
}

export async function deleteAlert(p: Player, arn: string) {
  await ownedBy(p, arn);
  await sns.send(new UnsubscribeCommand({ SubscriptionArn: arn }));
  return { ok: true };
}
