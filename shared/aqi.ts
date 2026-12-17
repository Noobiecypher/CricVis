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
