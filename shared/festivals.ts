/**
 * Festivals that reliably make Delhi NCR's air worse for a few hours, mostly from fireworks and bonfires.
 *
 * The CAMS forecast does not know about these (it has no firework emissions), so for the hours below we raise the
 * corrected forecast by a factor. The factors are deliberately modest, cautious estimates, not measurements:
 * studies of Diwali in Delhi report anything from a small rise to several-fold peaks on the night itself
 * (e.g. PLOS One 2018, doi:10.1371/journal.pone.0200371; CSE's yearly Diwali-night analyses), and the size depends
 * on weather and on how well the firecracker ban holds. We would rather warn a little than not at all.
 *
 * Dates are the main day in Delhi (IST). Moving festivals need adding each year; check against the
 * Government of India holiday list.
 */
export interface FestivalSpan {
  /** IST start, inclusive, "YYYY-MM-DDTHH" */
  from: string;
  /** IST end, exclusive */
  to: string;
  /** Multiplier on PM2.5 for these hours. */
  factor: number;
}

export interface Festival {
  id: string;
  name: string;
  /** What it does to the air, in a sentence. */
  why: string;
  spans: FestivalSpan[];
}

/** One night of fireworks: the evening and night itself, then a lingering tail into the next morning. */
const fireworksNight = (day: string, next: string, peak: number, tail: number): FestivalSpan[] => [
  { from: `${day}T18`, to: `${next}T06`, factor: peak },
  { from: `${next}T06`, to: `${next}T14`, factor: tail },
];

export const FESTIVALS: Festival[] = [
  // Diwali: the biggest firework night of the year, inside the worst season for smog.
  ...([['2026-11-08', '2026-11-09'], ['2027-10-29', '2027-10-30']] as const).map(([d, n]) => ({
    id: `diwali-${d.slice(0, 4)}`, name: 'Diwali',
    why: 'Fireworks from the evening into the night; smoke usually lingers into the next morning.',
    spans: fireworksNight(d, n, 1.8, 1.3),
  })),
  // Gurpurab (Guru Nanak Jayanti): fireworks in the evening, mostly in Sikh neighbourhoods.
  ...([['2026-11-24', '2026-11-25'], ['2027-11-14', '2027-11-15']] as const).map(([d, n]) => ({
    id: `gurpurab-${d.slice(0, 4)}`, name: 'Gurpurab',
    why: 'Evening fireworks in many neighbourhoods.',
    spans: fireworksNight(d, n, 1.25, 1.1),
  })),
  // Dussehra: Ravan effigies packed with firecrackers are burnt at dusk.
  ...(['2026-10-20', '2027-10-09'] as const).map((d) => ({
    id: `dussehra-${d.slice(0, 4)}`, name: 'Dussehra',
    why: 'Effigies packed with firecrackers are burnt at dusk.',
    spans: [{ from: `${d}T17`, to: `${d}T23`, factor: 1.2 }],
  })),
  // New Year's Eve: midnight fireworks and bonfires, every year.
  ...[2026, 2027].map((y) => ({
    id: `nye-${y}`, name: "New Year's Eve",
    why: 'Fireworks and bonfires around midnight.',
    spans: [{ from: `${y}-12-31T21`, to: `${y + 1}-01-01T04`, factor: 1.3 }],
  })),
  // Lohri: large community bonfires on the evening of 13 January (Punjabi and Haryanvi neighbourhoods).
  ...[2027, 2028].map((y) => ({
    id: `lohri-${y}`, name: 'Lohri',
    why: 'Community bonfires through the evening.',
    spans: [{ from: `${y}-01-13T18`, to: `${y}-01-14T00`, factor: 1.15 }],
  })),
];

/** IST "YYYY-MM-DDTHH" for an instant. */
export function istHourKey(iso: string): string {
  const d = new Date(Date.parse(iso) + 5.5 * 3.6e6);
  return d.toISOString().slice(0, 13);
}

/** The festival affecting this hour, if any, and by how much. */
export function festivalAt(iso: string): { festival: Festival; factor: number } | null {
  const k = istHourKey(iso);
  for (const f of FESTIVALS) {
    for (const s of f.spans) if (k >= s.from && k < s.to) return { festival: f, factor: s.factor };
  }
  return null;
}

/** Festivals starting within `days` of `now` (or under way), soonest first. */
export function upcomingFestivals(now: Date, days: number): { festival: Festival; starts: string }[] {
  const nowK = istHourKey(now.toISOString());
  const endK = istHourKey(new Date(now.getTime() + days * 24 * 3.6e6).toISOString());
  return FESTIVALS
    .map((f) => ({ festival: f, from: f.spans[0].from, to: f.spans[f.spans.length - 1].to }))
    .filter((x) => x.to > nowK && x.from < endK)
    .sort((a, b) => a.from.localeCompare(b.from))
    // IST "YYYY-MM-DDTHH" back to an instant
    .map((x) => ({ festival: x.festival, starts: new Date(Date.parse(`${x.from}:00:00Z`) - 5.5 * 3.6e6).toISOString() }));
}
