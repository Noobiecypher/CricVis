import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { AlertState } from '../../shared/alerts.js';
import type { AccuracySummary, Actual, Prediction } from '../../shared/accuracy.js';
import type { GroundStatus, StationReading } from '../../shared/types.js';

/**
 * Single-table layout:
 *   pk=GROUND        sk=<groundId>        latest GroundStatus
 *   pk=STATION       sk=<stationId>       latest StationReading
 *   pk=HIST#<ground> sk=<iso time>        estimate history (expires after 3 days)
 *   pk=ALERT         sk=<groundId>        alert de-duplication state
 *   pk=META          sk=lastRun           run summary
 *   pk=PRED#<ground> sk=<target>#<lead>   what we forecast for an hour, made <lead> hours before (expires after 9 days)
 *   pk=ACT#<ground>  sk=<hour>            nearest monitor's reading for that hour (expires after 9 days)
 *   pk=META          sk=accuracy          latest accuracy score
 */
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const table = () => {
  const t = process.env.TABLE_NAME;
  if (!t) throw new Error('TABLE_NAME is not set');
  return t;
};

async function batchPut(items: Record<string, unknown>[]) {
  for (let i = 0; i < items.length; i += 25) {
    let pending: { PutRequest: { Item: Record<string, unknown> } }[] = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
    for (let attempt = 0; pending.length && attempt < 5; attempt++) {
      const res = await doc.send(new BatchWriteCommand({ RequestItems: { [table()]: pending } }));
      pending = (res.UnprocessedItems?.[table()] as typeof pending) ?? [];
      if (pending.length) await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
    }
  }
}

export async function saveRun(statuses: GroundStatus[], stations: StationReading[], now: Date, summary: Record<string, unknown>) {
  const ttl = Math.floor(now.getTime() / 1000) + 3 * 24 * 3600;
  await batchPut([
    ...statuses.map((s) => ({ pk: 'GROUND', sk: s.id, data: s })),
    ...stations.map((s) => ({ pk: 'STATION', sk: s.stationId, data: s, ttl: Math.floor(now.getTime() / 1000) + 2 * 24 * 3600 })),
    ...statuses.map((s) => ({
      pk: `HIST#${s.id}`, sk: now.toISOString(), ttl,
      data: { time: now.toISOString(), pm25: s.estimate.pm25, confidence: s.estimate.confidence },
    })),
  ]);
  await doc.send(new PutCommand({ TableName: table(), Item: { pk: 'META', sk: 'lastRun', data: { at: now.toISOString(), ...summary } } }));
}

async function queryAll<T>(pk: string, sinceSk?: string): Promise<T[]> {
  const out: T[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const res = await doc.send(new QueryCommand({
      TableName: table(),
      KeyConditionExpression: sinceSk ? 'pk = :pk AND sk >= :s' : 'pk = :pk',
      ExpressionAttributeValues: sinceSk ? { ':pk': pk, ':s': sinceSk } : { ':pk': pk },
      ExclusiveStartKey: start,
    }));
    for (const item of res.Items ?? []) out.push(item.data as T);
    start = res.LastEvaluatedKey;
  } while (start);
  return out;
}

export const loadGrounds = () => queryAll<GroundStatus>('GROUND');
export const loadStations = () => queryAll<StationReading>('STATION');
export const loadHistory = (groundId: string, since: Date) =>
  queryAll<{ time: string; pm25: number | null; confidence: number }>(`HIST#${groundId}`, since.toISOString());

export async function loadMeta(): Promise<{ at: string } | null> {
  const res = await doc.send(new GetCommand({ TableName: table(), Key: { pk: 'META', sk: 'lastRun' } }));
  return (res.Item?.data as { at: string }) ?? null;
}

const ACC_TTL_S = 9 * 24 * 3600;

export async function savePredictions(list: Prediction[], actuals: Actual[]) {
  const ttl = (iso: string) => Math.floor(Date.parse(iso) / 1000) + ACC_TTL_S;
  await batchPut([
    ...list.map((p) => ({ pk: `PRED#${p.groundId}`, sk: `${p.target}#${String(p.lead).padStart(2, '0')}`, ttl: ttl(p.target), data: p })),
    ...actuals.map((a) => ({ pk: `ACT#${a.groundId}`, sk: a.hour, ttl: ttl(a.hour), data: a })),
  ]);
}

export const loadPredictions = (groundId: string, since: Date) => queryAll<Prediction>(`PRED#${groundId}`, since.toISOString());
export const loadActuals = (groundId: string, since: Date) => queryAll<Actual>(`ACT#${groundId}`, since.toISOString());

export async function saveAccuracy(summary: AccuracySummary) {
  await doc.send(new PutCommand({ TableName: table(), Item: { pk: 'META', sk: 'accuracy', data: summary } }));
}

export async function loadAccuracy(): Promise<AccuracySummary | null> {
  const res = await doc.send(new GetCommand({ TableName: table(), Key: { pk: 'META', sk: 'accuracy' } }));
  return (res.Item?.data as AccuracySummary) ?? null;
}

export async function loadAlertState(): Promise<Map<string, AlertState>> {
  const list = await queryAll<AlertState>('ALERT');
  return new Map(list.map((a) => [a.groundId, a]));
}

export async function saveAlertState(states: AlertState[]) {
  await batchPut(states.map((s) => ({ pk: 'ALERT', sk: s.groundId, data: s })));
}

/** A signed-in player's saved settings: their starred grounds (synced across their devices). */
export interface Profile { favourites: string[]; updatedAt: string | null }

export async function loadProfile(sub: string): Promise<Profile> {
  const res = await doc.send(new GetCommand({ TableName: table(), Key: { pk: `USER#${sub}`, sk: 'PROFILE' } }));
  const item = res.Item as { favourites?: string[]; updatedAt?: string } | undefined;
  return { favourites: item?.favourites ?? [], updatedAt: item?.updatedAt ?? null };
}

export async function saveFavourites(sub: string, favourites: string[]): Promise<Profile> {
  const updatedAt = new Date().toISOString();
  await doc.send(new PutCommand({ TableName: table(), Item: { pk: `USER#${sub}`, sk: 'PROFILE', favourites, updatedAt } }));
  return { favourites, updatedAt };
}
