import type { HourWeather } from './weather.js';
/** Types shared by the Lambda functions and the web app. */

export interface Ground {
  id: string;
  name: string;
  campus: string;
  lat: number;
  lon: number;
  /** Who to call to book or check the ground. Numbers come from official sites; verify before relying on them. */
  contact?: GroundContact;
}

export interface GroundContact {
  /** Display phone number, if an official one was found. */
  phone?: string;
  /** Which office the number or link reaches. */
  label: string;
  /** Page the details came from. */
  source: string;
}

/** One live PM2.5 reading from a monitoring station (OpenAQ). */
export interface StationReading {
  stationId: string;
  name: string;
  provider: string;
  lat: number;
  lon: number;
  pm25: number;
  pm10?: number;
  /** OpenAQ sensor id of the PM2.5 sensor, used to fetch hourly history. */
  sensorId?: number;
  /** ISO time the station measured this value (not when we fetched it). */
  observedAt: string;
}

/** How one station contributed to a ground's estimate. */
export interface Contribution {
  stationId: string;
  name: string;
  distanceKm: number;
  ageMinutes: number;
  pm25: number;
  /** Final weight, 0..1, after distance and staleness discounts. */
  weight: number;
  distanceFactor: number;
  freshnessFactor: number;
}

export type ConfidenceLabel = 'high' | 'medium' | 'low' | 'none';

export interface GroundEstimate {
  pm25: number | null;
  /** Plausible range given how far / how old the evidence is. */
  low: number | null;
  high: number | null;
  /** 0..1 */
  confidence: number;
  confidenceLabel: ConfidenceLabel;
  /** Plain-language reason for the confidence, e.g. "Nearest station 0.4 km, 12 min ago". */
  confidenceReason: string;
  /** Sum of station weights: how much live evidence backs the estimate. */
  evidence: number;
  /** Weighted spread between stations (µg/m³). */
  spread: number;
  usedModel: boolean;
  contributions: Contribution[];
}

export interface ForecastPoint extends HourWeather {
  /** ISO UTC hour */
  time: string;
  /** Model PM2.5 after correcting it toward live readings. */
  pm25: number;
  /** Raw model value from Open-Meteo / CAMS. */
  modelPm25: number;
  /** Set when a festival raised this hour: the festival's id and the factor applied. */
  festival?: string;
  festivalFactor?: number;
}

export interface PracticeWindow {
  start: string;
  end: string;
  avgPm25: number;
  category: string;
  /** True when every cleaner window had fog, rain or strong gusts, so this one was picked on air alone. */
  weatherIgnored?: boolean;
}

export interface GroundStatus extends Ground {
  updatedAt: string;
  estimate: GroundEstimate;
  /** Upper end of the range: what we rank by, so uncertainty is never rewarded. */
  cautiousPm25: number | null;
  category: string;
  advice: string;
  modelNowPm25: number | null;
  /** How the model was corrected for this ground. */
  calibration: import('./calibrate.js').Calibration;
  forecast: ForecastPoint[];
  bestWindow: PracticeWindow | null;
  rank: number;
}

export interface StatusResponse {
  generatedAt: string;
  lastRunAt: string | null;
  grounds: GroundStatus[];
  stations: StationReading[];
  history: Record<string, { time: string; pm25: number | null; confidence: number }[]>;
  recommendation: {
    groundId: string | null;
    window: PracticeWindow | null;
    headline: string;
  };
  /** How close past forecasts came to the monitors; null until the record has been scored once. */
  accuracy?: import('./accuracy.js').AccuracySummary | null;
}
