import { round } from './estimate.js';

/**
 * The CAMS model gets the rhythm of a Delhi winter day right but badly
 * overstates the swing: it can show 260 µg/m³ at breakfast and 30 by
 * mid-afternoon, when monitors read 270 and 120. We fit, per ground,
 *     log(observed) = a + b · log(model)
 * over the last ~2 days of hourly pairs from the nearest monitor. b < 1
 * squeezes the model's exaggerated swing; a fixes its overall level.
 */
export interface Calibration {
  a: number;
  b: number;
  n: number;
  /** Fit quality in log space, 0..1. */
  r2: number;
  method: 'regression' | 'ratio' | 'none';
  stationName?: string;
}

export const MIN_PAIRS = 12;
const B_MIN = 0.2;
const B_MAX = 1.2;

export const IDENTITY: Calibration = { a: 0, b: 1, n: 0, r2: 0, method: 'none' };

export function fitCalibration(pairs: { model: number; observed: number }[]): Calibration | null {
  const pts = pairs.filter((p) => p.model > 1 && p.observed > 1).map((p) => ({ x: Math.log(p.model), y: Math.log(p.observed) }));
  if (pts.length < MIN_PAIRS) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
  const syy = pts.reduce((s, p) => s + (p.y - my) ** 2, 0);
  let b = sxx > 1e-9 ? sxy / sxx : 0;
  b = Math.min(B_MAX, Math.max(B_MIN, b));
  const a = my - b * mx;
  const ssRes = pts.reduce((s, p) => s + (p.y - (a + b * p.x)) ** 2, 0);
  const r2 = syy > 1e-9 ? Math.max(0, 1 - ssRes / syy) : 0;
  return { a: round(a, 4), b: round(b, 4), n, r2: round(r2, 3), method: 'regression' };
}

export function applyCalibration(c: Calibration, model: number): number {
  if (c.method === 'none' || model <= 0) return model;
  return Math.exp(c.a + c.b * Math.log(model));
}

/** Pair hourly observations with model hours (both keyed by ISO UTC hour). */
export function pairByHour(
  observed: { time: string; value: number }[],
  model: { time: string; pm25: number }[],
): { model: number; observed: number }[] {
  const m = new Map(model.map((p) => [p.time, p.pm25]));
  const out: { model: number; observed: number }[] = [];
  for (const o of observed) {
    const v = m.get(o.time);
    if (v != null) out.push({ model: v, observed: o.value });
  }
  return out;
}
