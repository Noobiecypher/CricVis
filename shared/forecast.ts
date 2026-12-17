import { bandFor } from './aqi.js';
import { PRACTICE_HOURS, PRACTICE_WINDOW_HOURS, TIME_ZONE } from './grounds.js';
import type { ForecastPoint, PracticeWindow } from './types.js';
import { round } from './estimate.js';
import { applyCalibration, IDENTITY, type Calibration } from './calibrate.js';

/**
 * Forecast = calibrated model (see calibrate.ts), then nudged so the current
 * hour matches our live estimate. That nudge fades over ~6 hours, because the
 * live reading says little about tomorrow but a lot about the next hour.
 */
export const BIAS_FADE_HOURS = 6;

export function correctForecast(
  raw: { time: string; pm25: number }[],
  liveNow: number | null,
  modelNow: number | null,
  now: Date,
  calibration: Calibration = IDENTITY,
): ForecastPoint[] {
  const calNow = modelNow != null ? applyCalibration(calibration, modelNow) : null;
  const bias = liveNow != null && calNow != null && calNow > 1
    ? Math.min(2.5, Math.max(0.4, liveNow / calNow))
    : 1;
  return raw
    .filter((p) => new Date(p.time).getTime() >= now.getTime() - 3.6e6)
    .map((p) => {
      const leadH = Math.max(0, (new Date(p.time).getTime() - now.getTime()) / 3.6e6);
      const b = 1 + (bias - 1) * 0.5 ** (leadH / BIAS_FADE_HOURS);
      return { time: p.time, modelPm25: round(p.pm25, 1), pm25: round(applyCalibration(calibration, p.pm25) * b, 1) };
    });
}

export function localHour(iso: string): number {
  const h = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TIME_ZONE }).format(new Date(iso));
  return Number(h) % 24;
}

/** Cleanest consecutive N-hour block inside practice hours, from the next full hour on. */
export function bestWindow(forecast: ForecastPoint[], now: Date, hours = PRACTICE_WINDOW_HOURS): PracticeWindow | null {
  const future = forecast.filter((p) => new Date(p.time).getTime() >= now.getTime() - 30 * 60 * 1000);
  let best: PracticeWindow | null = null;
  for (let i = 0; i + hours <= future.length; i++) {
    const slice = future.slice(i, i + hours);
    const contiguous = slice.every((p, k) => k === 0 || new Date(p.time).getTime() - new Date(slice[k - 1].time).getTime() === 3.6e6);
    if (!contiguous) continue;
    const inHours = slice.every((p) => {
      const h = localHour(p.time);
      return h >= PRACTICE_HOURS.start && h < PRACTICE_HOURS.end;
    });
    if (!inHours) continue;
    const avg = slice.reduce((s, p) => s + p.pm25, 0) / hours;
    if (!best || avg < best.avgPm25) {
      const end = new Date(new Date(slice[hours - 1].time).getTime() + 3.6e6).toISOString();
      best = { start: new Date(slice[0].time).toISOString(), end, avgPm25: round(avg, 1), category: bandFor(avg).category };
    }
  }
  return best;
}
