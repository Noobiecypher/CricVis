/**
 * Accuracy record: how close our forecasts came to what the nearest air monitor then measured.
 *
 * Every hour the ingest job saves, for each ground, what we expect at a set of lead times (1 to 72 hours ahead),
 * along with the raw model's number. It also records the nearest monitor's reading for the hour that just passed,
 * if a monitor is close enough and its reading is fresh and plausible. Pairing the two, hour by hour, gives the
 * score: our own estimate is never used as the "truth", so we do not mark our own homework.
 */
import { bandFor } from './aqi.js';
import { haversineKm } from './geo.js';
import type { Ground, GroundStatus, StationReading } from './types.js';

/** Lead times we keep, in hours ahead of the hour the forecast was made in. */
export const LEADS = [1, 3, 6, 12, 18, 24, 36, 48, 60, 72] as const;
export const BUCKETS = [
  { id: 'next6', label: 'Next 6 hours', max: 6 },
  { id: 'tomorrow', label: '6 to 24 hours ahead', max: 24 },
  { id: 'days', label: '1 to 3 days ahead', max: 72 },
] as const;
export type BucketId = (typeof BUCKETS)[number]['id'];

/** A monitor further than this from a ground does not stand in for it. */
export const ACTUAL_MAX_KM = 3;
/** Readings older than this are not filed (the monitor has probably stopped reporting). */
export const ACTUAL_MAX_AGE_H = 6;
/** "Close" means within this many µg/m³. */
export const CLOSE_UGM3 = 20;
/** Days of pairs the score covers. */
export const WINDOW_DAYS = 7;
/** Fewer pairs than this in a bucket and we say we are still collecting. */
export const MIN_PAIRS = 30;

const HOUR = 3.6e6;
export const hourFloor = (t: number) => Math.floor(t / HOUR) * HOUR;

export interface Prediction { groundId: string; target: string; lead: number; pm25: number; model: number }
export interface Actual { groundId: string; hour: string; pm25: number; stationId: string; km: number }

/** What each ground's forecast says at each kept lead time, made now. */
export function predictionsAt(statuses: GroundStatus[], now: Date): Prediction[] {
  const base = hourFloor(now.getTime());
  const out: Prediction[] = [];
  for (const s of statuses) {
    for (const p of s.forecast) {
      const lead = Math.round((Date.parse(p.time) - base) / HOUR);
      if ((LEADS as readonly number[]).includes(lead)) out.push({ groundId: s.id, target: p.time, lead, pm25: p.pm25, model: p.modelPm25 });
    }
  }
  return out;
}

/**
 * The reading to score against: the nearest monitor within 3 km with a plausible value, filed under the hour it was
 * measured in. Monitors publish an hour or two late, so a reading up to 6 hours old still counts: it fills its own
 * hour, not the current one.
 */
export function actualsAt(grounds: Ground[], stations: StationReading[], now: Date): Actual[] {
  const out: Actual[] = [];
  for (const g of grounds) {
    const near = stations
      .filter((s) => s.pm25 > 0 && s.pm25 < 1000 && now.getTime() - Date.parse(s.observedAt) < ACTUAL_MAX_AGE_H * 3.6e6)
      .map((s) => ({ s, km: haversineKm(g.lat, g.lon, s.lat, s.lon) }))
      .filter((x) => x.km <= ACTUAL_MAX_KM)
      .sort((a, b) => a.km - b.km)[0];
    if (near) {
      out.push({
        groundId: g.id, hour: new Date(hourFloor(Date.parse(near.s.observedAt))).toISOString(),
        pm25: near.s.pm25, stationId: near.s.stationId, km: Math.round(near.km * 10) / 10,
      });
    }
  }
  return out;
}

export interface BucketScore {
  id: BucketId;
  label: string;
  pairs: number;
  /** Share of hours within ±20 µg/m³, ours and the raw model's. */
  close: number | null;
  modelClose: number | null;
  /** Share of hours in the right air-quality band. */
  band: number | null;
  /** Mean absolute error, µg/m³. */
  mae: number | null;
  modelMae: number | null;
}

export interface AccuracySummary {
  updatedAt: string;
  since: string | null;
  days: number;
  grounds: number;
  pairs: number;
  closeWithin: number;
  buckets: BucketScore[];
}

/** Pair predictions with actuals for the same ground and hour, and score them by lead-time bucket. */
export function scoreAccuracy(predictions: Prediction[], actuals: Actual[], now: Date): AccuracySummary {
  const actual = new Map(actuals.map((a) => [`${a.groundId}|${a.hour}`, a]));
  const from = now.getTime() - WINDOW_DAYS * 24 * HOUR;
  const pairs = predictions
    .filter((p) => Date.parse(p.target) >= from && Date.parse(p.target) <= now.getTime())
    .map((p) => ({ p, a: actual.get(`${p.groundId}|${p.target}`) }))
    .filter((x): x is { p: Prediction; a: Actual } => !!x.a);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  const buckets = BUCKETS.map((b, i): BucketScore => {
    const min = i ? BUCKETS[i - 1].max : 0;
    const set = pairs.filter(({ p }) => p.lead > min && p.lead <= b.max);
    const n = set.length;
    const ok = n >= MIN_PAIRS;
    const err = set.map(({ p, a }) => Math.abs(p.pm25 - a.pm25));
    const merr = set.map(({ p, a }) => Math.abs(p.model - a.pm25));
    return {
      id: b.id, label: b.label, pairs: n,
      close: ok ? pct(err.filter((e) => e <= CLOSE_UGM3).length, n) : null,
      modelClose: ok ? pct(merr.filter((e) => e <= CLOSE_UGM3).length, n) : null,
      band: ok ? pct(set.filter(({ p, a }) => bandFor(p.pm25).category === bandFor(a.pm25).category).length, n) : null,
      mae: ok ? Math.round(err.reduce((s, e) => s + e, 0) / n) : null,
      modelMae: ok ? Math.round(merr.reduce((s, e) => s + e, 0) / n) : null,
    };
  });
  const times = pairs.map(({ p }) => Date.parse(p.target));
  return {
    updatedAt: now.toISOString(),
    since: times.length ? new Date(Math.min(...times)).toISOString() : null,
    days: WINDOW_DAYS,
    grounds: new Set(pairs.map(({ p }) => p.groundId)).size,
    pairs: pairs.length,
    closeWithin: CLOSE_UGM3,
    buckets,
  };
}
