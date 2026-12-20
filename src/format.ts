import { lang, t } from './i18n';

const IST = 'Asia/Kolkata';
const LOCALE = lang === 'hi' ? 'hi-IN-u-nu-latn' : 'en-IN';

// Formatters are built once: constructing an Intl.DateTimeFormat costs far more than using one,
// and the 72-hour grid formats hundreds of times per render.
const TIME = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true });
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: IST, weekday: 'short', day: 'numeric', month: lang === 'hi' ? 'long' : 'short' });
const HOUR24 = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: 'numeric', hour12: false });
const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { timeZone: IST, weekday: 'long' });
const WEEKDAY_SHORT = new Intl.DateTimeFormat(LOCALE, { timeZone: IST, weekday: 'short' });
const SPOKEN = new Intl.DateTimeFormat('en-US', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true });

export function timeIST(iso: string): string {
  return TIME.format(new Date(iso));
}

/** Hour of the day in IST, 0–23. */
export const localHourIST = (iso: string) => Number(HOUR24.format(new Date(iso))) % 24;
export const longDayIST = (iso: string) => WEEKDAY.format(new Date(iso));
export const shortDayIST = (iso: string) => WEEKDAY_SHORT.format(new Date(iso));
/** "3:30 PM", for screen-reader labels. */
export const spokenIST = (iso: string) => SPOKEN.format(new Date(iso));

/** Clock time in IST, e.g. "2:30pm". Forecast hours are whole hours in UTC, so in IST they land on the half hour. */
export function hourIST(iso: string): string {
  return TIME.format(new Date(iso)).replace(/\s/g, '').toLowerCase();
}

/** Axis labels: the same "2:30pm" form as everywhere else on the site. */
export const axisIST = hourIST;

export function dayIST(iso: string): string {
  return DAY.format(new Date(iso));
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return t('just now');
  if (min < 60) return t('{n} min ago', { n: min });
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? t('{h} h {m} min ago', { h, m }) : t('{h} h ago', { h });
  const d = Math.round(h / 24);
  return d === 1 ? t('1 day ago') : t('{n} days ago', { n: d });
}

/** A length of time: "1 h", "2.5 h". */
export const hoursText = (n: number | string) => (Number(n) === 1 ? t('1 h') : t('{n} h', { n }));

export type Freshness = 'fresh' | 'ageing' | 'stale';
export function freshness(iso: string, now = Date.now()): Freshness {
  const h = (now - new Date(iso).getTime()) / 3.6e6;
  return h < 1.5 ? 'fresh' : h < 4 ? 'ageing' : 'stale';
}

export const fmt = (n: number | null | undefined) => (n == null ? '–' : Math.round(n).toString());
