import { aqiFromPm25, bandFor } from '../shared/aqi';
import { FESTIVALS } from '../shared/festivals';
import type { ForecastPoint, GroundStatus } from '../shared/types';
import { weatherFlags } from '../shared/weather';
import { hourIST, longDayIST } from './format';
import { PLANNER } from './paths';
import { lang, t } from './i18n';
import { flagText, weatherText } from './wording';
import { fieldOf, lineLabel, NEAREST_METRO } from './metro';

/** Weather and festival notes across a block of forecast hours, worst first. */
export function blockNotes(points: ForecastPoint[]): { weather: string | null; flags: string[]; festival: string | null } {
  const flags = [...new Set(points.flatMap((p) => weatherFlags(p)))].map(flagText);
  const first = points.find((p) => p.visibilityM != null || p.windKmh != null);
  const festId = points.find((p) => p.festival)?.festival;
  const fest = festId ? FESTIVALS.find((f) => f.id === festId) : null;
  return { weather: first ? weatherText(first) : null, flags, festival: fest ? `${t(fest.name)}: ${t(fest.why).toLowerCase()}` : null };
}

/**
 * A ready-to-send WhatsApp message for a practice session. wa.me opens WhatsApp (app or web) with the text filled in
 * and lets the player pick the team group; nothing is sent until they press send.
 */
export function whatsappLink(g: GroundStatus, start: string, end: string, avgPm25: number): string {
  const points = g.forecast.filter((p) => p.time >= start && p.time < end);
  const band = bandFor(Math.round(avgPm25));
  const notes = blockNotes(points);
  const metro = NEAREST_METRO[g.id]?.[0];
  const [lat, lon] = fieldOf(g);
  const page = new URL(PLANNER, location.origin);
  page.searchParams.set('ground', g.id);
  if (lang !== 'en') page.searchParams.set('lang', lang); // the team opens it in the language of the message
  const weather = notes.weather ? [...notes.flags, notes.weather].join(' · ') : null;
  // No emoji: WhatsApp turns them into � on some computers when they arrive through a link. *Stars* make bold.
  const lines = [
    `*${t('Cricket practice: {name}', { name: t(g.name) })}*`,
    t(g.campus),
    '',
    `*${t('When:')}* ${longDayIST(start)}, ${hourIST(start)}–${hourIST(end)} IST`,
    `*${t('Air:')}* ${t('{band}, AQI {aqi} (PM2.5 about {pm} µg/m³)', { band: t(band.category), aqi: aqiFromPm25(avgPm25), pm: Math.round(avgPm25) })}`,
    weather ? `*${t('Weather:')}* ${weather[0].toUpperCase()}${weather.slice(1)}` : null,
    notes.festival ? `*${t('Festival:')}* ${notes.festival}` : null,
    `*${t('Advice:')}* ${t(band.advice)}`,
    metro ? `*${t('Nearest metro:')}* ${t('{name} ({line} line), {km} km', { name: metro.name, line: lineLabel(metro), km: metro.km.toFixed(1) })}` : null,
    '',
    // First link in the message, so WhatsApp's preview card is about our page rather than Google Maps.
    `*${t('Latest air and hours:')}* ${page.toString()}`,
    `*${t('Directions:')}* https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`,
  ].filter((l) => l != null);
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
