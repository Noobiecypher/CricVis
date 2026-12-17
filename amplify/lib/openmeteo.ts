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
  // The CAMS global grid is 0.4° (~45 km), so grounds within 0.1° of each other get the same series:
  // ask once per 0.1° cell. This keeps the free API's daily call count flat as grounds are added.
  const key = (c: { lat: number; lon: number }) => `${c.lat.toFixed(1)},${c.lon.toFixed(1)}`;
  const cells = [...new Map(coords.map((c) => [key(c), c])).values()];
  const url = `${BASE}?latitude=${cells.map((c) => c.lat).join(',')}&longitude=${cells.map((c) => c.lon).join(',')}`
    + '&hourly=pm2_5&timezone=GMT&past_days=2&forecast_days=3';
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.json();
  const list = Array.isArray(body) ? body : [body];
  const series = list.map((loc: { hourly: { time: string[]; pm2_5: (number | null)[] } }): ModelSeries => ({
    points: loc.hourly.time
      .map((t, i) => ({ time: new Date(`${t}:00Z`).toISOString(), pm25: loc.hourly.pm2_5[i] }))
      .filter((p): p is { time: string; pm25: number } => p.pm25 != null),
  }));
  const byCell = new Map(cells.map((c, i) => [key(c), series[i]]));
  return coords.map((c) => byCell.get(key(c))!);
}

/** Model value for the hour containing `now`. */
export function valueAt(series: ModelSeries, now: Date): number | null {
  const hour = new Date(now);
  hour.setUTCMinutes(0, 0, 0);
  const p = series.points.find((x) => x.time === hour.toISOString());
  return p ? p.pm25 : null;
}
