import { PM25_BANDS } from './aqi.js';
import { localHour } from './forecast.js';
import { PRACTICE_HOURS } from './grounds.js';
import type { GroundStatus } from './types.js';

/** Per-ground memory so we don't spam: the band we last alerted for and when. */
export interface AlertState {
  groundId: string;
  lastBand: number | null;
  lastAlertAt: string | null;
}

export interface AlertMessage {
  groundId: string;
  /** Cautious PM2.5 used for subscriber thresholds (SNS numeric filter). */
  pm25: number;
  subject: string;
  body: string;
}

/** Only alert when even the cautious estimate is no worse than "Poor" and we trust it. */
export const ALERT_MAX_PM25 = 120;
export const ALERT_MIN_CONFIDENCE = 0.3;
export const REPEAT_AFTER_HOURS = 6;

const bandIndex = (pm: number) => PM25_BANDS.findIndex((b) => pm <= b.max);

export function decideAlerts(
  statuses: GroundStatus[],
  previous: Map<string, AlertState>,
  now: Date,
): { messages: AlertMessage[]; next: AlertState[] } {
  const messages: AlertMessage[] = [];
  const next: AlertState[] = [];
  const hour = localHour(now.toISOString());
  const practiceTime = hour >= PRACTICE_HOURS.start - 1 && hour < PRACTICE_HOURS.end;

  for (const s of statuses) {
    const prev = previous.get(s.id) ?? { groundId: s.id, lastBand: null, lastAlertAt: null };
    const pm = s.cautiousPm25;
    const qualifies = pm != null && pm <= ALERT_MAX_PM25 && s.estimate.confidence >= ALERT_MIN_CONFIDENCE;
    if (!qualifies) {
      // Air got worse (or we lost confidence): forget, so the next improvement alerts again.
      next.push({ groundId: s.id, lastBand: null, lastAlertAt: prev.lastAlertAt });
      continue;
    }
    const band = bandIndex(pm!);
    const hoursSince = prev.lastAlertAt ? (now.getTime() - new Date(prev.lastAlertAt).getTime()) / 3.6e6 : Infinity;
    const improved = prev.lastBand == null || band < prev.lastBand;
    const shouldSend = practiceTime && (improved || hoursSince >= REPEAT_AFTER_HOURS);
    if (shouldSend) {
      messages.push({
        groundId: s.id,
        pm25: Math.round(pm!),
        subject: `Clear Air Window: ${s.name} is ${s.category.toLowerCase()} now`,
        body: [
          `${s.name} (${s.campus}) looks ${s.category.toLowerCase()} right now.`,
          `Estimated PM2.5: ${s.estimate.pm25} µg/m³ (likely ${s.estimate.low}–${s.estimate.high}), confidence ${s.estimate.confidenceLabel}.`,
          s.estimate.confidenceReason,
          `Advice: ${s.advice}`,
        ].join('\n'),
      });
      next.push({ groundId: s.id, lastBand: band, lastAlertAt: now.toISOString() });
    } else {
      next.push({ groundId: s.id, lastBand: prev.lastBand ?? band, lastAlertAt: prev.lastAlertAt });
    }
  }
  return { messages, next };
}
