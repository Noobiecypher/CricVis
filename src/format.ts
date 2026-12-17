const IST = 'Asia/Kolkata';

export function timeIST(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
}

/** Clock time in IST, e.g. "2:30pm". Forecast hours are whole hours in UTC, so in IST they land on the half hour. */
export function hourIST(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(iso)).replace(/\s/g, '').toLowerCase();
}

/** Short form for tight axis labels, e.g. "2:30p". */
export function axisIST(iso: string): string {
  return hourIST(iso).replace(/m$/, '');
}

export function dayIST(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m ? `${h} h ${m} min ago` : `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export type Freshness = 'fresh' | 'ageing' | 'stale';
export function freshness(iso: string, now = Date.now()): Freshness {
  const h = (now - new Date(iso).getTime()) / 3.6e6;
  return h < 1.5 ? 'fresh' : h < 4 ? 'ageing' : 'stale';
}

export const fmt = (n: number | null | undefined) => (n == null ? '–' : Math.round(n).toString());
