import { fitCalibration, pairByHour, type Calibration } from '../../shared/calibrate.js';
import { haversineKm } from '../../shared/geo.js';
import { DELHI_BBOX } from '../../shared/grounds.js';
import { buildStatuses, type ModelInput } from '../../shared/pipeline.js';
import type { Ground, GroundStatus, StationReading } from '../../shared/types.js';
import { fetchSensorHours, fetchStations } from './openaq.js';
import { fetchForecasts, fetchWeather, valueAt, type ModelSeries } from './openmeteo.js';

export interface CollectResult {
  stations: StationReading[];
  statuses: GroundStatus[];
  openaqOk: boolean;
  modelOk: boolean;
  weatherOk: boolean;
}

/** One full run: live readings + forecasts -> calibrated, ranked ground statuses. */
export async function collect(grounds: Ground[], apiKey: string, now = new Date()): Promise<CollectResult> {
  const [stationsRes, modelRes, weatherRes] = await Promise.allSettled([
    fetchStations({ apiKey, bbox: DELHI_BBOX, now }),
    fetchForecasts(grounds),
    fetchWeather(grounds),
  ]);
  if (weatherRes.status === 'rejected') console.error('Open-Meteo weather failed', weatherRes.reason);
  const weather = weatherRes.status === 'fulfilled' ? weatherRes.value : null;
  if (stationsRes.status === 'rejected') console.error('OpenAQ failed', stationsRes.reason);
  if (modelRes.status === 'rejected') console.error('Open-Meteo failed', modelRes.reason);
  const stations = stationsRes.status === 'fulfilled' ? stationsRes.value : [];
  const series = modelRes.status === 'fulfilled' ? modelRes.value : null;

  const calibrations = series ? await calibrate(grounds, stations, series, apiKey, now) : grounds.map(() => null);
  const models: (ModelInput | null)[] = series
    ? series.map((s, i) => ({ now: valueAt(s, now), points: s.points, calibration: calibrations[i], weather: weather?.[i] ?? null }))
    : grounds.map(() => null);

  return {
    stations,
    statuses: buildStatuses(grounds, stations, models, now),
    openaqOk: stationsRes.status === 'fulfilled',
    modelOk: modelRes.status === 'fulfilled',
    weatherOk: weatherRes.status === 'fulfilled',
  };
}

/** Fit model-vs-monitor for each ground using its nearest live monitor's last 48 hours. */
async function calibrate(
  grounds: Ground[],
  stations: StationReading[],
  series: ModelSeries[],
  apiKey: string,
  now: Date,
): Promise<(Calibration | null)[]> {
  const recent = stations.filter((s) => s.sensorId && now.getTime() - Date.parse(s.observedAt) < 6 * 3.6e6);
  const nearest = grounds.map((g) =>
    recent
      .map((s) => ({ s, d: haversineKm(g.lat, g.lon, s.lat, s.lon) }))
      .sort((a, b) => a.d - b.d)[0]?.s ?? null,
  );
  const from = new Date(now.getTime() - 48 * 3.6e6);
  const cache = new Map<number, Promise<{ time: string; value: number }[]>>();
  const hoursFor = (id: number) => {
    if (!cache.has(id)) cache.set(id, fetchSensorHours(id, from, now, { apiKey }).catch((e) => { console.warn(`hours ${id}`, e); return []; }));
    return cache.get(id)!;
  };
  return Promise.all(grounds.map(async (_, i) => {
    const st = nearest[i];
    if (!st?.sensorId) return null;
    const pairs = pairByHour(await hoursFor(st.sensorId), series[i].points);
    const fit = fitCalibration(pairs);
    return fit ? { ...fit, stationName: st.name } : null;
  }));
}
