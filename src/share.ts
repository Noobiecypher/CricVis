import { aqiFromPm25, bandFor } from '../shared/aqi';
import { FESTIVALS } from '../shared/festivals';
import type { ForecastPoint, GroundStatus } from '../shared/types';
import { FLAG_TEXT, weatherFlags, weatherLine } from '../shared/weather';
import { hourIST, longDayIST } from './format';
import { PLANNER } from './paths';
import { fieldOf, lineLabel, NEAREST_METRO } from './metro';

/** Weather and festival notes across a block of forecast hours, worst first. */
export function blockNotes(points: ForecastPoint[]): { weather: string | null; flags: string[]; festival: string | null } {
  const flags = [...new Set(points.flatMap((p) => weatherFlags(p)))].map((f) => FLAG_TEXT[f]);
  const first = points.find((p) => p.visibilityM != null || p.windKmh != null);
  const festId = points.find((p) => p.festival)?.festival;
  const fest = festId ? FESTIVALS.find((f) => f.id === festId) : null;
  return { weather: first ? weatherLine(first) : null, flags, festival: fest ? `${fest.name}: ${fest.why.toLowerCase()}` : null };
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
  const lines = [
    `🏏 Practice: ${g.name}, ${g.campus}`,
    `🕑 ${longDayIST(start)} ${hourIST(start)}–${hourIST(end)} IST`,
    `🌫️ PM2.5 about ${Math.round(avgPm25)} µg/m³ · AQI ${aqiFromPm25(avgPm25)} (${band.category})`,
    notes.weather ? `🌤️ ${notes.flags.length ? `${notes.flags.join(', ')} · ` : ''}${notes.weather}` : null,
    notes.festival ? `🎆 ${notes.festival}` : null,
    `💡 ${band.advice}`,
    metro ? `🚇 Nearest metro: ${metro.name} (${lineLabel(metro)} line), ${metro.km.toFixed(1)} km` : null,
    `📍 https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`,
    `Checked on Clear Air Window: ${page.toString()}`,
  ].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
