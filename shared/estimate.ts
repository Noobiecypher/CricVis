import { haversineKm } from './geo.js';
import type { Contribution, Ground, GroundEstimate, StationReading } from './types.js';

/**
 * Estimating PM2.5 at a ground from stations that are near or far, fresh or stale.
 *
 * Every reading gets a weight = distanceFactor × freshnessFactor:
 *   distanceFactor  = 1 / (1 + (d / D_HALF)²)   — 1 next door, 0.5 at 2 km, ~0.14 at 5 km
 *   freshnessFactor = 0.5 ^ (age / AGE_HALF)    — halves every 90 minutes
 *
 * The estimate is the weighted mean of readings, plus a weak "prior" from the
 * CAMS forecast model so a ground with no usable station still gets a number.
 * The total weight ("evidence") drives confidence, and confidence sets how wide
 * the plausible range is. We rank grounds by the top of that range, so an old,
 * distant reading can never make a ground look better than it is.
 */
export const PARAMS = {
  D_HALF_KM: 2,
  AGE_HALF_HOURS: 1.5,
  MAX_DISTANCE_KM: 25,
  MAX_AGE_HOURS: 12,
  /** Weight given to the model, about the same as a fresh station ~5 km away. */
  MODEL_WEIGHT: 0.12,
  /** Evidence at which confidence reaches 0.5. */
  EVIDENCE_HALF: 0.2,
  MIN_REL_ERROR: 0.12,
  MAX_EXTRA_REL_ERROR: 0.6,
};

export function distanceFactor(km: number): number {
  return 1 / (1 + (km / PARAMS.D_HALF_KM) ** 2);
}

export function freshnessFactor(ageHours: number): number {
  return 0.5 ** (Math.max(0, ageHours) / PARAMS.AGE_HALF_HOURS);
}

export function labelFor(confidence: number, evidence: number, hasModel = false): GroundEstimate['confidenceLabel'] {
  if (evidence === 0 && !hasModel) return 'none';
  if (confidence >= 0.6) return 'high';
  if (confidence >= 0.3) return 'medium';
  return 'low';
}

function fmtAge(min: number): string {
  if (min < 60) return `${Math.round(min)} min ago`;
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1) : Math.round(h)} h ago`;
}

export function estimateGround(
  ground: Pick<Ground, 'lat' | 'lon'>,
  readings: StationReading[],
  now: Date,
  modelPm25: number | null = null,
): GroundEstimate {
  const contributions: Contribution[] = [];
  for (const r of readings) {
    if (!Number.isFinite(r.pm25) || r.pm25 < 0 || r.pm25 > 1000) continue;
    const distanceKm = haversineKm(ground.lat, ground.lon, r.lat, r.lon);
    const ageHours = (now.getTime() - new Date(r.observedAt).getTime()) / 3.6e6;
    if (distanceKm > PARAMS.MAX_DISTANCE_KM || ageHours > PARAMS.MAX_AGE_HOURS || ageHours < -0.25) continue;
    const df = distanceFactor(distanceKm);
    const ff = freshnessFactor(ageHours);
    contributions.push({
      stationId: r.stationId,
      name: r.name,
      distanceKm: round(distanceKm, 2),
      ageMinutes: Math.max(0, Math.round(ageHours * 60)),
      pm25: r.pm25,
      weight: df * ff,
      distanceFactor: round(df, 3),
      freshnessFactor: round(ff, 3),
    });
  }
  contributions.sort((a, b) => b.weight - a.weight);

  const evidence = contributions.reduce((s, c) => s + c.weight, 0);
  const hasModel = modelPm25 != null && Number.isFinite(modelPm25);

  if (evidence === 0 && !hasModel) {
    return {
      pm25: null, low: null, high: null, confidence: 0, confidenceLabel: 'none',
      confidenceReason: 'No station within 25 km reported in the last 12 hours.',
      evidence: 0, spread: 0, usedModel: false, contributions,
    };
  }

  const wModel = hasModel ? PARAMS.MODEL_WEIGHT : 0;
  const sumWV = contributions.reduce((s, c) => s + c.weight * c.pm25, 0);
  const pm25 = (sumWV + wModel * (modelPm25 ?? 0)) / (evidence + wModel);

  // Weighted spread among stations: if stations disagree, trust drops.
  const spread = evidence > 0
    ? Math.sqrt(contributions.reduce((s, c) => s + c.weight * (c.pm25 - sumWV / evidence) ** 2, 0) / evidence)
    : 0;
  const agreement = pm25 > 0 ? 1 / (1 + spread / pm25) : 1;

  const confidence = (evidence / (evidence + PARAMS.EVIDENCE_HALF)) * agreement;
  const relErr = PARAMS.MIN_REL_ERROR + PARAMS.MAX_EXTRA_REL_ERROR * (1 - confidence);

  const top = contributions[0];
  let confidenceReason: string;
  if (!top) {
    confidenceReason = 'No usable station nearby, so this is the forecast model only.';
  } else {
    const parts = [`Nearest useful station ${top.name} is ${top.distanceKm.toFixed(1)} km away, reported ${fmtAge(top.ageMinutes)}`];
    if (top.distanceKm > 4) parts.push('which is far for a ground-level reading');
    if (top.ageMinutes > 180) parts.push('and the reading is stale');
    if (spread > 0.35 * pm25 && contributions.length > 1) parts.push('and nearby stations disagree');
    confidenceReason = parts.join(', ') + '.';
  }

  return {
    pm25: round(pm25, 1),
    low: round(Math.max(0, pm25 * (1 - relErr)), 1),
    high: round(pm25 * (1 + relErr), 1),
    confidence: round(confidence, 3),
    confidenceLabel: labelFor(confidence, evidence, hasModel),
    confidenceReason,
    evidence: round(evidence, 3),
    spread: round(spread, 1),
    usedModel: hasModel,
    contributions: contributions.slice(0, 8).map((c) => ({ ...c, weight: round(c.weight, 4) })),
  };
}

export function round(n: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
