import type { GroundStatus } from '../../shared/types';
import { PRACTICE_HOURS } from '../../shared/grounds';
import { weatherFlags, type WeatherFlag } from '../../shared/weather';
import { t } from '../i18n';
import { flagText, practiceHoursText } from '../wording';
import { dayIST, localHourIST } from '../format';

const ICON: Record<WeatherFlag, string> = { 'dense-fog': '🌫️', fog: '🌫️', rain: '🌧️', gusts: '💨', windy: '🍃' };
const DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

const vis = (m: number) => (m >= 10000 ? t('{n} km', { n: '10+' }) : m >= 1000 ? t('{n} km', { n: (m / 1000).toFixed(1) }) : t('{n} m', { n: Math.round(m / 10) * 10 }));
const sky = (flags: WeatherFlag[]) => (flags.length ? flags.map((f) => `${ICON[f]} ${flagText(f)}`).join(', ') : `☀️ ${t('Clear for play')}`);

/**
 * The weather at this ground: the forecast for the ground's own spot (a ~5 km cell around its field), now and for
 * each of the next three days' practice hours (6 am to 6 pm).
 */
export function GroundWeather({ g, compact = false }: { g: GroundStatus; compact?: boolean }) {
  const now = Date.now();
  const points = g.forecast.filter((p) => p.tempC != null || p.windKmh != null || p.visibilityM != null);
  if (!points.length) return null;
  const current = points.find((p) => Date.parse(p.time) + 3.6e6 > now) ?? points[0];
  const nowFlags = weatherFlags(current);
  const nowLine = [
    current.tempC != null ? `${Math.round(current.tempC)}°C` : null,
    current.windKmh != null ? t('wind {n} km/h', { n: Math.round(current.windKmh) }) : null,
    current.visibilityM != null ? t('visibility {d}', { d: vis(current.visibilityM) }) : null,
    current.rainPct != null ? t('rain {n}%', { n: Math.round(current.rainPct) }) : null,
  ].filter(Boolean).join(' · ');

  if (compact) {
    return <p className="gw-compact"><span>{t('Weather here now:')}</span> {nowFlags.length ? `${sky(nowFlags)} · ` : ''}{nowLine}</p>;
  }

  // One row per day, over practice hours only.
  const days = new Map<string, typeof points>();
  for (const p of points) {
    const h = localHourIST(p.time);
    if (h < PRACTICE_HOURS.start || h >= PRACTICE_HOURS.end || Date.parse(p.time) + 3.6e6 < now) continue;
    const k = DAY_KEY.format(new Date(p.time));
    days.set(k, [...(days.get(k) ?? []), p]);
  }
  const rows = [...days.values()].slice(0, 3).map((ps) => {
    const temps = ps.map((p) => p.tempC).filter((x): x is number => x != null);
    const winds = ps.map((p) => p.gustKmh ?? p.windKmh).filter((x): x is number => x != null);
    const rain = Math.max(0, ...ps.map((p) => p.rainPct ?? 0));
    const flags = new Set(ps.flatMap((p) => weatherFlags(p)));
    const fogHours = ps.filter((p) => p.visibilityM != null && p.visibilityM < 1000).length;
    return {
      day: dayIST(ps[0].time),
      temp: temps.length ? `${Math.round(Math.min(...temps))}–${Math.round(Math.max(...temps))}°C` : '–',
      wind: winds.length ? t('{n} km/h', { n: Math.round(Math.max(...winds)) }) : '–',
      rain: `${Math.round(rain)}%`,
      note: fogHours ? `🌫️ ${t('Fog for {n} h', { n: fogHours })}` : flags.has('rain') ? `🌧️ ${flagText('rain')}` : flags.has('gusts') ? `💨 ${flagText('gusts')}` : flags.has('windy') ? `🍃 ${flagText('windy')}` : `☀️ ${t('Fine')}`,
    };
  });

  return (
    <div className="gw">
      <p className="gw-now"><b>{t('Weather at this ground now')}</b> {sky(nowFlags)} · {nowLine}</p>
      {rows.length > 0 && (
        <table className="gw-days">
          <caption>{t("Practice hours ({hours}), forecast for this ground's location", { hours: practiceHoursText() })}</caption>
          <thead><tr><th scope="col">{t('Day')}</th><th scope="col">{t('Temp')}</th><th scope="col">{t('Gusts up to')}</th><th scope="col">{t('Rain chance')}</th><th scope="col">{t('Conditions')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.day}><th scope="row">{r.day}</th><td>{r.temp}</td><td>{r.wind}</td><td>{r.rain}</td><td>{r.note}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
