/**
 * Hourly PM2.5 forecast from the CAMS global model, served free by Open-Meteo.
 * Docs: https://open-meteo.com/en/docs/air-quality-api
 */
const BASE = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export interface ModelSeries {
  /** ISO UTC hours */
  points: { time: string; pm25: number }[];
}

export async function fetchForecasts(
  coords: { lat: number; lon: number }[],
  fetchImpl: typeof fetch = fetch,
): Promise<ModelSeries[]> {
  const url = `${BASE}?latitude=${coords.map((c) => c.lat).join(',')}&longitude=${coords.map((c) => c.lon).join(',')}`
    + '&hourly=pm2_5&timezone=GMT&past_days=2&forecast_days=3';
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.json();
  const list = Array.isArray(body) ? body : [body];
  return list.map((loc: { hourly: { time: string[]; pm2_5: (number | null)[] } }) => ({
    points: loc.hourly.time
      .map((t, i) => ({ time: new Date(`${t}:00Z`).toISOString(), pm25: loc.hourly.pm2_5[i] }))
      .filter((p): p is { time: string; pm25: number } => p.pm25 != null),
  }));
}

/** Model value for the hour containing `now`. */
export function valueAt(series: ModelSeries, now: Date): number | null {
  const hour = new Date(now);
  hour.setUTCMinutes(0, 0, 0);
  const p = series.points.find((x) => x.time === hour.toISOString());
  return p ? p.pm25 : null;
}
