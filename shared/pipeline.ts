import { bandFor } from './aqi.js';
import { estimateGround } from './estimate.js';
import { bestWindow, correctForecast, withWeather } from './forecast.js';
import { HORIZON_HOURS } from './grounds.js';
import type { HourWeather } from './weather.js';
import { IDENTITY, type Calibration } from './calibrate.js';
import type { Ground, GroundStatus, PracticeWindow, StationReading, StatusResponse } from './types.js';

export interface ModelInput {
  /** Model PM2.5 for the current hour at this ground, if available. */
  now: number | null;
  points: { time: string; pm25: number }[];
  calibration?: Calibration | null;
  /** Hourly fog, wind and rain at this ground, if the weather call worked. */
  weather?: ({ time: string } & HourWeather)[] | null;
}

/** Turn raw station readings + model forecasts into ranked ground statuses. */
export function buildStatuses(
  grounds: Ground[],
  stations: StationReading[],
  models: (ModelInput | null)[],
  now: Date,
): GroundStatus[] {
  const statuses = grounds.map((g, i): GroundStatus => {
    const model = models[i] ?? null;
    const estimate = estimateGround(g, stations, now, model?.now ?? null);
    const calibration = model?.calibration ?? IDENTITY;
    const horizon = now.getTime() + HORIZON_HOURS * 3.6e6;
    const forecast = model
      ? withWeather(correctForecast(model.points, estimate.pm25, model.now, now, calibration), model.weather).filter((p) => Date.parse(p.time) <= horizon)
      : [];
    const band = bandFor(estimate.pm25);
    return {
      ...g,
      updatedAt: now.toISOString(),
      estimate,
      cautiousPm25: estimate.high,
      category: band.category,
      advice: band.advice,
      modelNowPm25: model?.now ?? null,
      calibration,
      forecast,
      bestWindow: bestWindow(forecast, now),
      rank: 0,
    };
  });
  rankStatuses(statuses);
  return statuses;
}

/** Rank by the cautious (upper) estimate; grounds with no data go last. */
export function rankStatuses(statuses: GroundStatus[]): void {
  const sorted = [...statuses].sort((a, b) => (a.cautiousPm25 ?? Infinity) - (b.cautiousPm25 ?? Infinity));
  sorted.forEach((s, i) => { s.rank = i + 1; });
}

export function recommend(statuses: GroundStatus[], fmt: (w: PracticeWindow) => string): StatusResponse['recommendation'] {
  const ranked = [...statuses].sort((a, b) => a.rank - b.rank);
  const bestNow = ranked.find((s) => s.cautiousPm25 != null);
  let bestTime: GroundStatus | undefined;
  for (const s of statuses) {
    if (s.bestWindow && (!bestTime || windowScore(s) < windowScore(bestTime))) bestTime = s;
  }
  if (!bestNow) return { groundId: null, window: null, headline: 'Not enough recent readings to recommend a ground.' };
  if (bestTime?.bestWindow) {
    return {
      groundId: bestTime.id,
      window: bestTime.bestWindow,
      headline: `${bestTime.name}, ${fmt(bestTime.bestWindow)} (about ${Math.round(bestTime.bestWindow.avgPm25)} µg/m³, ${bestTime.bestWindow.category.toLowerCase()})`,
    };
  }
  return {
    groundId: bestNow.id,
    window: null,
    headline: `${bestNow.name} right now (${bestNow.category.toLowerCase()}, up to ${Math.round(bestNow.cautiousPm25!)} µg/m³)`,
  };
}

export function formatWindowIST(w: PracticeWindow, now: Date = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const start = new Date(w.start);
  const end = new Date(w.end);
  const t = (d: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
  const tomorrow = new Date(now.getTime() + 24 * 3.6e6);
  const label = day(start) === day(now) ? 'today' : day(start) === day(tomorrow) ? 'tomorrow' : new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long' }).format(start);
  return `${label} ${t(start)}–${t(end)}`;
}

/** How much to trust the forecast's level at this ground, 0..1, from the calibration fit. */
export function forecastTrust(s: Pick<GroundStatus, 'calibration'>): number {
  const c = s.calibration;
  if (!c || c.method !== 'regression') return 0;
  return Math.min(1, c.r2 / 0.5);
}

/**
 * Score for choosing between grounds' best windows: the expected PM2.5,
 * inflated when we know little about the ground now or the forecast fits it poorly.
 * Same idea as the ranking: uncertainty never earns a ground the top spot.
 */
export function windowScore(s: GroundStatus): number {
  if (!s.bestWindow) return Infinity;
  return s.bestWindow.avgPm25 * (1 + 0.5 * (1 - s.estimate.confidence)) * (1 + 0.5 * (1 - forecastTrust(s)));
}
