import type { StationReading } from '../../shared/types.js';

/**
 * OpenAQ v3 client. Pulls every reference-grade monitor (CPCB, DPCC, IMD, US
 * Embassy) in a bounding box that measures PM2.5, then each one's latest values.
 * Docs: https://docs.openaq.org/api
 */
const BASE = 'https://api.openaq.org/v3';
const PM25 = 2;
const PM10 = 1;

interface OaqLocation {
  id: number;
  name: string;
  isMonitor?: boolean;
  provider?: { name?: string };
  coordinates: { latitude: number; longitude: number };
  sensors: { id: number; parameter: { id: number; name: string } }[];
  datetimeLast?: { utc?: string } | null;
}

interface OaqLatest {
  datetime: { utc: string };
  value: number;
  sensorsId: number;
}

export interface OpenAqOptions {
  apiKey: string;
  bbox: [number, number, number, number];
  /** Skip stations whose last report is older than this. */
  maxAgeHours?: number;
  includeLowCost?: boolean;
  fetchImpl?: typeof fetch;
  now?: Date;
}

// OpenAQ allows 60 requests a minute. We watch the rate-limit headers and pause
// before running out instead of hammering into 429s.
let budget = { remaining: Infinity, resetAt: 0 };

async function get<T>(path: string, opts: OpenAqOptions, attempt = 0): Promise<T> {
  const f = opts.fetchImpl ?? fetch;
  if (budget.remaining <= 2 && Date.now() < budget.resetAt) {
    await sleep(budget.resetAt - Date.now() + 250);
    budget = { remaining: Infinity, resetAt: 0 };
  }
  if (budget.remaining !== Infinity) budget.remaining--;
  const res = await f(`${BASE}${path}`, { headers: { 'X-API-Key': opts.apiKey, Accept: 'application/json' } });
  const remaining = Number(res.headers.get('x-ratelimit-remaining'));
  const reset = Number(res.headers.get('x-ratelimit-reset'));
  if (Number.isFinite(remaining) && res.headers.has('x-ratelimit-remaining')) {
    budget = { remaining: Math.min(remaining, budget.remaining), resetAt: Date.now() + (Number.isFinite(reset) ? reset : 60) * 1000 };
  }
  if (res.status === 429 && attempt < 3) {
    const wait = Number(res.headers.get('x-ratelimit-reset') ?? '2');
    await sleep(Math.min(10, Math.max(1, wait)) * 1000);
    return get<T>(path, opts, attempt + 1);
  }
  if (!res.ok) throw new Error(`OpenAQ ${path} -> HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchStations(opts: OpenAqOptions): Promise<StationReading[]> {
  const now = opts.now ?? new Date();
  const maxAge = (opts.maxAgeHours ?? 24) * 3.6e6;
  const bbox = opts.bbox.join(',');
  const { results: locations } = await get<{ results: OaqLocation[] }>(
    `/locations?bbox=${bbox}&parameters_id=${PM25}&limit=1000`, opts,
  );

  const active = locations.filter((l) => {
    if (!opts.includeLowCost && l.isMonitor === false) return false;
    const last = l.datetimeLast?.utc ? new Date(l.datetimeLast.utc).getTime() : 0;
    return now.getTime() - last <= maxAge;
  });

  const out: StationReading[] = [];
  // Small batches keep us well under OpenAQ's 60 requests/minute limit.
  for (let i = 0; i < active.length; i += 5) {
    const batch = active.slice(i, i + 5);
    const results = await Promise.allSettled(batch.map((l) => get<{ results: OaqLatest[] }>(`/locations/${l.id}/latest`, opts)));
    results.forEach((r, k) => {
      const loc = batch[k];
      if (r.status !== 'fulfilled') {
        console.warn(`latest failed for location ${loc.id}: ${String(r.reason)}`);
        return;
      }
      const sensorParam = new Map(loc.sensors.map((s) => [s.id, s.parameter.id]));
      const pm25 = r.value.results.find((x) => sensorParam.get(x.sensorsId) === PM25);
      const pm10 = r.value.results.find((x) => sensorParam.get(x.sensorsId) === PM10);
      if (!pm25 || !Number.isFinite(pm25.value)) return;
      out.push({
        stationId: String(loc.id),
        name: loc.name,
        provider: loc.provider?.name ?? 'unknown',
        lat: loc.coordinates.latitude,
        lon: loc.coordinates.longitude,
        pm25: pm25.value,
        sensorId: pm25.sensorsId,
        pm10: pm10 && Number.isFinite(pm10.value) ? pm10.value : undefined,
        observedAt: new Date(pm25.datetime.utc).toISOString(),
      });
    });
    if (i + 5 < active.length) await sleep(600);
  }
  return out;
}

/** Hourly PM2.5 averages for one sensor, keyed to the hour each average is centred on. */
export async function fetchSensorHours(
  sensorId: number,
  from: Date,
  to: Date,
  opts: Pick<OpenAqOptions, 'apiKey' | 'fetchImpl'>,
): Promise<{ time: string; value: number }[]> {
  const q = `datetime_from=${from.toISOString()}&datetime_to=${to.toISOString()}&limit=200`;
  const { results } = await get<{ results: { value: number; period: { datetimeFrom: { utc: string }; datetimeTo: { utc: string } } }[] }>(
    `/sensors/${sensorId}/hours?${q}`, opts as OpenAqOptions,
  );
  return results
    .filter((r) => Number.isFinite(r.value) && r.value >= 0)
    .map((r) => {
      const mid = (Date.parse(r.period.datetimeFrom.utc) + Date.parse(r.period.datetimeTo.utc)) / 2;
      const hour = new Date(Math.round(mid / 3.6e6) * 3.6e6);
      return { time: hour.toISOString(), value: r.value };
    });
}
