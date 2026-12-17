import { bandFor } from './aqi.js';
import { PRACTICE_HOURS, PRACTICE_WINDOW_HOURS, TIME_ZONE } from './grounds.js';
import type { ForecastPoint, PracticeWindow } from './types.js';
import { round } from './estimate.js';
import { applyCalibration, IDENTITY, type Calibration } from './calibrate.js';
import { festivalAt } from './festivals.js';
import { blocksPractice, type HourWeather } from './weather.js';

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
      const fest = festivalAt(p.time);
      const pm = applyCalibration(calibration, p.pm25) * b * (fest?.factor ?? 1);
      const point: ForecastPoint = { time: p.time, modelPm25: round(p.pm25, 1), pm25: round(pm, 1) };
      if (fest) { point.festival = fest.festival.id; point.festivalFactor = fest.factor; }
      return point;
    });
}

/** Add each hour's weather to the forecast (matched by hour; hours without weather are left as they are). */
export function withWeather(f: ForecastPoint[], weather: ({ time: string } & HourWeather)[] | null | undefined): ForecastPoint[] {
  if (!weather?.length) return f;
  const byTime = new Map(weather.map((w) => [w.time, w]));
  return f.map((p) => {
    const w = byTime.get(p.time);
    if (!w) return p;
    const { time: _t, ...rest } = w;
    return { ...p, ...rest };
  });
}

export function localHour(iso: string): number {
  const h = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TIME_ZONE }).format(new Date(iso));
  return Number(h) % 24;
}

/**
 * Cleanest consecutive N-hour block inside practice hours, from the next full hour on, skipping hours with
 * fog, likely rain or strong gusts. If the weather rules out every block, the cleanest one is picked on air alone
 * and marked `weatherIgnored`.
 */
export function bestWindow(forecast: ForecastPoint[], now: Date, hours = PRACTICE_WINDOW_HOURS): PracticeWindow | null {
  return cleanest(forecast, now, hours, true) ?? (() => {
    const w = cleanest(forecast, now, hours, false);
    return w && { ...w, weatherIgnored: true };
  })();
}

function cleanest(forecast: ForecastPoint[], now: Date, hours: number, mindWeather: boolean): PracticeWindow | null {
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
    if (mindWeather && slice.some(blocksPractice)) continue;
    const avg = slice.reduce((s, p) => s + p.pm25, 0) / hours;
    if (!best || avg < best.avgPm25) {
      const end = new Date(new Date(slice[hours - 1].time).getTime() + 3.6e6).toISOString();
      best = { start: new Date(slice[0].time).toISOString(), end, avgPm25: round(avg, 1), category: bandFor(avg).category };
    }
  }
  return best;
}
