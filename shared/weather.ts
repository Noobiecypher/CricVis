/**
 * Weather that matters for an outdoor practice: fog (visibility), wind and rain.
 * Values come from Open-Meteo's free forecast API (best-match model) per ground.
 */
export interface HourWeather {
  /** Visibility in metres. */
  visibilityM?: number | null;
  /** Mean wind at 10 m, km/h. */
  windKmh?: number | null;
  /** Gusts at 10 m, km/h. */
  gustKmh?: number | null;
  /** Chance of rain, %. */
  rainPct?: number | null;
  /** Air temperature, °C. */
  tempC?: number | null;
}

export const FOG_M = 1000; // below this, fog: the ball is hard to pick up and roads are slow
export const DENSE_FOG_M = 200;
export const WINDY_KMH = 25;
export const GUSTY_KMH = 45;
export const RAIN_LIKELY_PCT = 60;

export type WeatherFlag = 'dense-fog' | 'fog' | 'rain' | 'gusts' | 'windy';

/** What, if anything, gets in the way of practice this hour. Most serious first. */
export function weatherFlags(w: HourWeather): WeatherFlag[] {
  const out: WeatherFlag[] = [];
  if (w.visibilityM != null && w.visibilityM < DENSE_FOG_M) out.push('dense-fog');
  else if (w.visibilityM != null && w.visibilityM < FOG_M) out.push('fog');
  if (w.rainPct != null && w.rainPct >= RAIN_LIKELY_PCT) out.push('rain');
  if (w.gustKmh != null && w.gustKmh >= GUSTY_KMH) out.push('gusts');
  else if (w.windKmh != null && w.windKmh >= WINDY_KMH) out.push('windy');
  return out;
}

/** Hours with fog, likely rain or strong gusts are left out of the best window; a steady breeze is only noted. */
export function blocksPractice(w: HourWeather): boolean {
  return weatherFlags(w).some((f) => f !== 'windy');
}

export const FLAG_TEXT: Record<WeatherFlag, string> = {
  'dense-fog': 'Dense fog',
  fog: 'Fog',
  rain: 'Rain likely',
  gusts: 'Strong gusts',
  windy: 'Windy',
};

/** "Visibility 400 m · wind 12 km/h · rain 10% · 14°C", skipping what we do not have. */
export function weatherLine(w: HourWeather): string {
  const parts: string[] = [];
  if (w.visibilityM != null) parts.push(`visibility ${w.visibilityM >= 10000 ? '10+ km' : w.visibilityM >= 1000 ? `${(w.visibilityM / 1000).toFixed(1)} km` : `${Math.round(w.visibilityM / 10) * 10} m`}`);
  if (w.windKmh != null) parts.push(`wind ${Math.round(w.windKmh)} km/h${w.gustKmh != null && w.gustKmh >= WINDY_KMH ? ` (gusts ${Math.round(w.gustKmh)})` : ''}`);
  if (w.rainPct != null) parts.push(`rain ${Math.round(w.rainPct)}%`);
  if (w.tempC != null) parts.push(`${Math.round(w.tempC)}°C`);
  return parts.join(' · ');
}
