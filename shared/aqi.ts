/**
 * India National AQI bands for PM2.5 (µg/m³) and what they mean for a
 * practice session. Bands follow CPCB's NAQI breakpoints.
 */
export interface Band {
  max: number;
  category: string;
  advice: string;
  color: string;
}

export const PM25_BANDS: Band[] = [
  { max: 30, category: 'Good', advice: 'Full practice, including fitness work.', color: '#2e9e5b' },
  { max: 60, category: 'Satisfactory', advice: 'Full practice. Keep water breaks regular.', color: '#8cbf3f' },
  { max: 90, category: 'Moderate', advice: 'Practice is fine, but cut long running and fitness drills.', color: '#e0b100' },
  { max: 120, category: 'Poor', advice: 'Short skills session only (nets, fielding). No fitness work.', color: '#e27a1f' },
  { max: 250, category: 'Very poor', advice: 'Move indoors or skip outdoor practice.', color: '#d03b3b' },
  { max: Infinity, category: 'Severe', advice: 'No outdoor practice.', color: '#7e1d4f' },
];

export function bandFor(pm25: number | null | undefined): Band {
  if (pm25 == null || Number.isNaN(pm25)) {
    return { max: NaN, category: 'No data', advice: 'Not enough recent readings to judge.', color: '#8a8f98' };
  }
  return PM25_BANDS.find((b) => pm25 <= b.max)!;
}

/**
 * India's AQI number for a PM2.5 concentration: CPCB's PM2.5 sub-index, a straight line inside each band
 * (0–30 µg/m³ → 0–50, 31–60 → 51–100, 61–90 → 101–200, 91–120 → 201–300, 121–250 → 301–400, 251+ → 401–500).
 * The official AQI averages over 24 hours and takes the worst of several pollutants; this is the hourly
 * PM2.5 part only, so it reads as "AQI (PM2.5)".
 */
const AQI_STEPS: [number, number, number, number][] = [
  [0, 30, 0, 50], [30, 60, 50, 100], [60, 90, 100, 200], [90, 120, 200, 300], [120, 250, 300, 400], [250, 380, 400, 500],
];
export function aqiFromPm25(pm25: number | null | undefined): number | null {
  if (pm25 == null || Number.isNaN(pm25)) return null;
  const c = Math.max(0, pm25);
  const step = AQI_STEPS.find(([, hi]) => c <= hi) ?? AQI_STEPS[AQI_STEPS.length - 1];
  const [clo, chi, ilo, ihi] = step;
  return Math.min(500, Math.round(ilo + ((Math.min(c, chi) - clo) * (ihi - ilo)) / (chi - clo)));
}
