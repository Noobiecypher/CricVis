import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { AlertState } from '../../shared/alerts.js';
import type { GroundStatus, StationReading } from '../../shared/types.js';

/**
 * Single-table layout:
 *   pk=GROUND        sk=<groundId>        latest GroundStatus
 *   pk=STATION       sk=<stationId>       latest StationReading
 *   pk=HIST#<ground> sk=<iso time>        estimate history (expires after 3 days)
 *   pk=ALERT         sk=<groundId>        alert de-duplication state
 *   pk=META          sk=lastRun           run summary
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

export async function loadAlertState(): Promise<Map<string, AlertState>> {
  const list = await queryAll<AlertState>('ALERT');
  return new Map(list.map((a) => [a.groundId, a]));
}

export async function saveAlertState(states: AlertState[]) {
  await batchPut(states.map((s) => ({ pk: 'ALERT', sk: s.groundId, data: s })));
}
