import type { GroundStatus } from '../shared/types';
import { FLAG_TEXT, weatherLine, type HourWeather, type WeatherFlag } from '../shared/weather';
import { PRACTICE_HOURS } from '../shared/grounds';
import { formatWindowIST } from '../shared/pipeline';
import { hourIST, longDayIST, dayIST } from './format';
import { lang, t } from './i18n';

/** Wording for things the shared code describes in English: the same facts, put together in the chosen language. */

export const flagText = (f: WeatherFlag) => t(FLAG_TEXT[f]);

const WX_HI: Record<string, string> = { visibility: 'दृश्यता', wind: 'हवा', gusts: 'झोंके', rain: 'बारिश', 'km/h': 'किमी/घंटा', km: 'किमी', m: 'मी' };
/** "visibility 6.9 km · wind 3 km/h · rain 0% · 23°C" */
export function weatherText(w: HourWeather): string {
  const line = weatherLine(w);
  return lang === 'hi' ? line.replace(/visibility|wind|gusts|rain|km\/h|\bkm\b|\bm\b/g, (x) => WX_HI[x]) : line;
}

/** "tomorrow 2:30 pm–4:30 pm" */
export function windowText(w: { start: string; end: string }): string {
  if (lang === 'en') return formatWindowIST(w as Parameters<typeof formatWindowIST>[0]);
  const day = dayIST(w.start);
  const label = day === dayIST(new Date().toISOString()) ? t('today')
    : day === dayIST(new Date(Date.now() + 864e5).toISOString()) ? t('tomorrow') : longDayIST(w.start);
  return `${label} ${hourIST(w.start)}–${hourIST(w.end)}`;
}

/** Why we trust a ground's number as much as we do (same rules as shared/estimate.ts). */
export function reasonText(g: GroundStatus): string {
  const e = g.estimate;
  const top = e.contributions[0];
  if (lang === 'en' || !top) return t(e.confidenceReason);
  const min = Math.round(top.ageMinutes);
  const age = min < 60 ? t('{n} min', { n: min }) : t('{n} h', { n: (min / 60).toFixed(1).replace('.0', '') });
  const parts = [t('The nearest useful station, {name}, is {km} km away and reported {age} ago', { name: top.name, km: top.distanceKm.toFixed(1), age })];
  if (top.distanceKm > 4) parts.push(t('that is far for a ground-level reading'));
  if (top.ageMinutes > 180) parts.push(t('the reading is stale'));
  if (e.spread > 0.35 * (e.pm25 ?? 0) && e.contributions.length > 1) parts.push(t('nearby stations disagree'));
  return `${parts.join('; ')}${t('.')}`;
}

/** Practice hours as "6 am to 6 pm". */
export const practiceHoursText = () => t('{from} am to {to} pm', { from: PRACTICE_HOURS.start, to: PRACTICE_HOURS.end - 12 });
