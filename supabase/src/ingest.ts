import { collect } from '../../amplify/lib/collect.js';
import { actualsAt, predictionsAt, scoreAccuracy, WINDOW_DAYS } from '../../shared/accuracy.js';
import { decideAlerts, type AlertMessage } from '../../shared/alerts.js';
import { GROUNDS } from '../../shared/grounds.js';
import { formatWindowIST, recommend } from '../../shared/pipeline.js';
import { alertMail, type SendMail } from './mail.js';
import type { Store } from './store.js';

export interface IngestDeps { store: Store; openaqKey: string; site: string; send: SendMail | null; now?: Date; gather?: typeof collect }

/** One run, every 15 minutes: live readings + forecasts -> ranked grounds, history, accuracy and alert emails. */
export async function ingest({ store, openaqKey, site, send, now = new Date(), gather = collect }: IngestDeps) {
  const { stations, statuses, openaqOk, modelOk, weatherOk } = await gather(GROUNDS, openaqKey, now);
  if (!openaqOk && !modelOk) throw new Error('Neither readings nor forecast arrived; keeping the last good data');

  await store.saveHistory(statuses, now);
  if (openaqOk) await store.saveActuals(actualsAt(GROUNDS, stations, now), now);

  // Once an hour, record what we forecast and re-score. A problem here must not hold up the live data or alerts.
  let accuracy = await store.loadAccuracy().catch(() => null);
  if (now.getUTCMinutes() < 15) {
    try {
      if (modelOk) await store.savePredictions(predictionsAt(statuses, now), now);
      const since = new Date(now.getTime() - (WINDOW_DAYS + 1) * 864e5);
      const [preds, acts] = await Promise.all([store.loadPredictions(since), store.loadActuals(since)]);
      accuracy = scoreAccuracy(preds, acts, now);
      await store.saveAccuracy(accuracy);
    } catch (err) { console.error('accuracy record failed', err); }
  }

  const hist = await store.loadHistory(new Date(now.getTime() - 864e5));
  await store.saveStatus({
    generatedAt: now.toISOString(),
    lastRunAt: now.toISOString(),
    grounds: statuses,
    stations: stations.filter((s) => now.getTime() - Date.parse(s.observedAt) < 864e5),
    history: Object.fromEntries(GROUNDS.map((g) => [g.id, hist.flatMap((h) => {
      const p = h.data[g.id];
      return p ? [{ time: h.sk, pm25: p[0], confidence: p[1] }] : [];
    })])),
    recommendation: recommend(statuses, (w) => formatWindowIST(w, now)),
    accuracy,
  });

  const emails = send && openaqOk ? await alerts(store, statuses, now, site, send) : 0;
  const summary = { stations: stations.length, openaqOk, modelOk, weatherOk, emails, seconds: Math.round((Date.now() - now.getTime()) / 1000) };
  console.log(JSON.stringify(summary));
  return summary;
}

async function alerts(store: Store, statuses: Parameters<typeof decideAlerts>[0], now: Date, site: string, send: SendMail) {
  const { messages, next } = decideAlerts(statuses, await store.loadAlertState(), now);
  // Saved first: if sending fails halfway, nobody gets the same alert again 15 minutes later.
  await store.saveAlertState(next);
  if (!messages.length) return 0;
  let sent = 0;
  for (const sub of await store.confirmedSubs()) {
    const mine = messagesFor(sub, messages);
    if (!mine.length) continue;
    try { await send(alertMail(site, sub, mine)); sent++; } catch (err) { console.error('alert email failed', (err as Error).message); }
  }
  return sent;
}

export const messagesFor = (sub: { ground_ids: string[]; max_pm25: number }, messages: AlertMessage[]) =>
  messages.filter((m) => sub.ground_ids.includes(m.groundId) && m.pm25 <= sub.max_pm25);
