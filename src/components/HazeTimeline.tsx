import { useFavourites } from '../site/account';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref, type SyntheticEvent } from 'react';
import { CityBadge, CityPicker, type CityChoice } from './CityPicker';
import { aqiFromPm25, bandFor, PM25_BANDS } from '../../shared/aqi';
import { FESTIVALS, upcomingFestivals } from '../../shared/festivals';
import { blocksPractice, weatherFlags, type WeatherFlag } from '../../shared/weather';
import { t as tr } from '../i18n';
import { flagText, practiceHoursText, weatherText } from '../wording';
import { blockNotes, whatsappLink } from '../share';
import { WhatsAppButton } from './WhatsAppButton';
import { PRACTICE_HOURS } from '../../shared/grounds';
import type { ForecastPoint, GroundStatus } from '../../shared/types';
import { axisIST, dayIST, hourIST, localHourIST as localHour, longDayIST as longDay, shortDayIST as shortDay, spokenIST as spokenHour, hoursText } from '../format';
import { isScrolling } from '../site/scrolling';

const isPractice = (iso: string) => {
  const h = localHour(iso);
  return h >= PRACTICE_HOURS.start && h < PRACTICE_HOURS.end;
};
const HOUR = 3.6e6;
const FESTIVAL_NOTICE_DAYS = 3;

/** Average over `hours` consecutive forecast hours starting at index i, or null if they run out or skip an hour. */
function blockAt(f: ForecastPoint[], i: number, hours: number) {
  const slice = f.slice(i, i + hours);
  if (slice.length < hours) return null;
  if (!slice.every((p, k) => k === 0 || Date.parse(p.time) - Date.parse(slice[k - 1].time) === HOUR)) return null;
  return {
    start: slice[0].time, end: new Date(Date.parse(slice[hours - 1].time) + HOUR).toISOString(),
    avg: slice.reduce((s, p) => s + p.pm25, 0) / hours,
    practice: slice.every((p) => isPractice(p.time)),
    clear: !slice.some(blocksPractice),
  };
}

/** A day name ("Thu, 17 Dec") needs about this many hour columns before the next one starts. */
const DAY_LABEL_COLS = 5;
const WX_ICON: Record<WeatherFlag, string> = { 'dense-fog': '🌫️', fog: '🌫️', rain: '🌧️', gusts: '💨', windy: '🍃' };

/**
 * Cleanest block of `hours` inside practice hours, from the current hour on, avoiding fog, likely rain and strong
 * gusts; if the weather rules out every block, the cleanest on air alone (same rule as the backend's bestWindow).
 */
function bestBlock(f: ForecastPoint[], hours: number, now: number) {
  let best: ReturnType<typeof blockAt> = null;
  let bestAny: ReturnType<typeof blockAt> = null;
  f.forEach((p, i) => {
    if (Date.parse(p.time) < now - 30 * 60 * 1000) return;
    const b = blockAt(f, i, hours);
    if (!b || !b.practice) return;
    if (!bestAny || b.avg < bestAny.avg) bestAny = b;
    if (b.clear && (!best || b.avg < (best as NonNullable<typeof best>).avg)) best = b;
  });
  return (best ?? bestAny) as ReturnType<typeof blockAt>;
}

type SortKey = 'rank' | 'window' | { hour: string };
type Probe = { row: number; col: number } | null;
type Meta = Map<string, { practice: boolean; day: string; hour: number; axis: string; spoken: string }>;
type Block = ReturnType<typeof blockAt>;

/** Position inside the stage, from layout alone (so a row sliding to its new place doesn't throw it off). */
function placeIn(stage: HTMLElement, el: HTMLElement) {
  let x = 0, y = 0;
  for (let e: HTMLElement | null = el; e && e !== stage; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y };
}

const cellOf = (e: SyntheticEvent): Probe => {
  const at = (e.target as HTMLElement).closest<HTMLElement>('[data-cell]')?.dataset.cell?.split('-');
  return at ? { row: Number(at[0]), col: Number(at[1]) } : null;
};

/**
 * One ground's row. Memoised, and it knows nothing about the pointed-at square: with 32 grounds there are 2,300
 * squares, so touching them on every mouse move made the grid stutter. The highlight is drawn on top instead.
 */
const HazeRow = memo(function HazeRow({ g, r, times, meta, win, best, planStart, planEnd, selected, hovered, starred, tabCol, onOpen }: {
  g: GroundStatus; r: number; times: string[]; meta: Meta; win: Block; best: boolean;
  planStart: string | null; planEnd: string | null; selected: boolean; hovered: boolean; starred: boolean;
  /** The column whose square takes keyboard focus, or -1. */
  tabCol: number; onOpen: (id: string) => void;
}) {
  const name = tr(g.name);
  const cells = useMemo(() => {
    const at = new Map(g.forecast.map((p) => [p.time, p]));
    return times.map((t, c) => {
      const p = at.get(t);
      if (!p) return <td key={t} />;
      const m = meta.get(t)!;
      const band = bandFor(Math.round(p.pm25));
      const inWin = win && t >= win.start && t < win.end;
      return (
        <td
          key={t}
          data-cell={`${r}-${c}`}
          tabIndex={tabCol === c ? 0 : -1}
          className={[
            'haze-cell',
            m.practice ? '' : 'haze-off',
            p.visibilityM != null && p.visibilityM < 1000 ? 'wx-fog' : '',
            p.festival ? 'fest' : '',
            inWin ? (best ? 'win win-best' : 'win') : '',
            inWin && t === win.start ? 'win-start' : '',
            inWin && Date.parse(t) + HOUR === Date.parse(win.end) ? 'win-end' : '',
            planStart && planEnd && t >= planStart && t < planEnd ? 'is-plan' : '',
          ].filter(Boolean).join(' ')}
          style={{ ['--cell' as string]: band.color }}
          aria-label={`${name}, ${m.spoken}, ${tr('{n} micrograms', { n: Math.round(p.pm25) })}, AQI ${aqiFromPm25(p.pm25)}, ${tr(band.category)}${weatherFlags(p).map((f) => `, ${flagText(f)}`).join('')}${p.festival ? `, ${tr('festival')}` : ''}`}
        />
      );
    });
  }, [g, name, r, times, meta, win, best, planStart, planEnd, tabCol]);
  return (
    <tr data-id={g.id} className={`${selected ? 'is-selected' : ''}${hovered ? ' is-hover' : ''}`}>
      <th scope="row" className="haze-ground-col">
        {starred && <span className="haze-star" title={tr('Starred')} aria-label={tr('Starred')}>★</span>}
        <button type="button" className="link-button" data-name={name} aria-pressed={selected} onClick={() => onOpen(g.id)}>{name}</button>
      </th>
      {cells}
    </tr>
  );
});

interface CardInfo { g: GroundStatus; p: ForecastPoint; x: number; y: number }

/** The details of the pointed-at square. It holds its own state, so moving the pointer redraws this and nothing else. */
const HazeCard = memo(function HazeCard({ ref }: { ref: Ref<(c: CardInfo | null) => void> }) {
  const [info, setInfo] = useState<CardInfo | null>(null);
  useImperativeHandle(ref, () => setInfo, []);
  if (!info) return null;
  const { g, p, x, y } = info;
  const band = bandFor(Math.round(p.pm25));
  const flags = weatherFlags(p);
  const wx = weatherText(p);
  const fest = p.festival ? FESTIVALS.find((f) => f.id === p.festival) : null;
  const W = 300;
  const left = Math.max(8, Math.min(x - W / 2, window.innerWidth - W - 8));
  return (
    <div className="haze-card" role="tooltip" style={{ left, width: W, ...(y > 220 ? { bottom: window.innerHeight - y + 10 } : { top: y + 42 }) }}>
      <strong className="haze-card-title">{tr(g.name)}</strong>
      <span className="haze-card-time">{dayIST(p.time)}, {hourIST(p.time)} IST</span>
      <span className="haze-card-value">
        <span className="haze-swatch" style={{ background: band.color }} aria-hidden="true" />
        <b>{Math.round(p.pm25)}</b> µg/m³ <span className="haze-card-aqi">AQI {aqiFromPm25(p.pm25)}</span> <span className="haze-card-cat">{tr(band.category)}</span>
      </span>
      {wx && <span className="haze-card-wx">{flags.length ? <b>{flags.map((f) => `${WX_ICON[f]} ${flagText(f)}`).join(', ')} · </b> : null}{wx}</span>}
      {fest && <span className="haze-card-fest">🎆 {tr(fest.name)}: {tr(fest.why)} {tr('We raised this hour by {n}%.', { n: Math.round(((p.festivalFactor ?? 1) - 1) * 100) })}</span>}
      <span className="haze-card-model">{fest ? tr('Model said {n}; corrected against live readings and the festival.', { n: Math.round(p.modelPm25) }) : tr('Model said {n}; corrected against live readings.', { n: Math.round(p.modelPm25) })}</span>
      <span className="haze-card-advice">{tr(band.advice)}</span>
    </div>
  );
});

/** The map and the list follow the pointer only once it rests this long, so sweeping across the grid stays smooth. */
const HOVER_REST_MS = 90;

/**
 * Grounds × next 72 hours, each cell tinted by the corrected forecast, with fog, wind, rain and festival marks.
 * Point at, tap or arrow-key through a cell to read it; click it to plan a session there.
 */
export const HazeTimeline = memo(function HazeTimeline({ cityChoice, grounds, groundId, selected, onSelect, onOpen, hovered = null, onHover }: {
  cityChoice: CityChoice;
  grounds: GroundStatus[];
  groundId: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  /** A ground's name was clicked: select it and go to its details. */
  onOpen: (id: string) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
}) {
  const favs = useFavourites();
  const [hours, setHours] = useState(2);
  const [practiceOnly, setPracticeOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('rank');
  const [focus, setFocus] = useState({ row: 0, col: 0 });
  const [plan, setPlan] = useState<{ groundId: string; time: string } | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<(c: CardInfo | null) => void>(null);
  const probe = useRef<Probe>(null);
  const frame = useRef(0);
  const rest = useRef(0);
  const rowTops = useRef(new Map<string, number>());

  const now = Date.now();
  // Festival notes appear only from 3 days before the festival, when it is inside the 72-hour forecast.
  const festivalsAhead = useMemo(() => upcomingFestivals(new Date(), FESTIVAL_NOTICE_DAYS), []);
  const allTimes = grounds.find((g) => g.forecast.length)?.forecast.map((p) => p.time) ?? [];
  const timeKey = allTimes.join();
  const times = useMemo(() => allTimes.filter((t) => !practiceOnly || isPractice(t)), [timeKey, practiceOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const meta: Meta = useMemo(() => new Map(allTimes.map((t) => [t, {
    practice: isPractice(t), day: dayIST(t), hour: localHour(t), axis: axisIST(t), spoken: `${longDay(t)} ${spokenHour(t)}`,
  }])), [timeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each ground's own best block for the chosen length, and the overall pick among grounds we trust.
  const windows = useMemo(() => new Map(grounds.map((g) => [g.id, bestBlock(g.forecast, hours, now)])), [grounds, hours]); // eslint-disable-line react-hooks/exhaustive-deps
  const overall = useMemo(() => {
    const trusted = grounds.filter((g) => g.estimate.confidenceLabel === 'high' || g.estimate.confidenceLabel === 'medium');
    const pool = trusted.some((g) => windows.get(g.id)) ? trusted : grounds;
    let best: { id: string; avg: number } | null = null;
    for (const g of pool) {
      const w = windows.get(g.id);
      if (w && (!best || w.avg < best.avg)) best = { id: g.id, avg: w.avg };
    }
    return best?.id ?? groundId;
  }, [grounds, windows, groundId]);

  const pmAt = (g: GroundStatus, t: string) => g.forecast.find((p) => p.time === t) ?? null;
  const rows = useMemo(() => {
    const list = [...grounds];
    if (sort === 'window') list.sort((a, b) => (windows.get(a.id)?.avg ?? Infinity) - (windows.get(b.id)?.avg ?? Infinity));
    else if (typeof sort === 'object') list.sort((a, b) => (pmAt(a, sort.hour)?.pm25 ?? Infinity) - (pmAt(b, sort.hour)?.pm25 ?? Infinity));
    return list;
  }, [grounds, sort, windows]); // eslint-disable-line react-hooks/exhaustive-deps


  // Slide rows to their new places when the order changes (skipped when reduced motion is asked for).
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-id]').forEach((tr) => {
      const id = tr.dataset.id!;
      const before = rowTops.current.get(id);
      const after = tr.offsetTop;
      rowTops.current.set(id, after);
      if (reduce || before == null || before === after) return;
      tr.animate([{ transform: `translateY(${before - after}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }, [rows]);

  // Pointing at a square: move the highlight and the card directly, at most once per frame, without going through
  // React. The rows and column heading are marked with data-on, which React leaves alone.
  const rowsRef = useRef(rows);
  const timesRef = useRef(times);
  rowsRef.current = rows;
  timesRef.current = times;
  const paint = useCallback(() => {
    const stage = stageRef.current, light = lightRef.current, table = tableRef.current;
    if (!stage || !light || !table) return;
    const at = probe.current;
    const body = table.tBodies[0];
    const tr = at && body.rows[at.row];
    const td = at && tr ? tr.cells[at.col + 1] : null;
    const g = at && rowsRef.current[at.row];
    const p = at && g ? g.forecast.find((f) => f.time === timesRef.current[at.col]) : null;
    const marks = (on: Element[]) => {
      table.querySelectorAll('[data-on]').forEach((e) => { if (!on.includes(e)) e.removeAttribute('data-on'); });
      on.forEach((e) => e.setAttribute('data-on', ''));
    };
    if (!at || !tr || !td || !g || !p) { light.hidden = true; marks([]); cardRef.current?.(null); return; }
    // All measuring first, then all changes, so the browser lays the page out only once.
    const lastRow = body.rows[body.rows.length - 1];
    const lastCell = lastRow.cells[lastRow.cells.length - 1];
    const a = placeIn(stage, td), from = placeIn(stage, body.rows[0].cells[1]), to = placeIn(stage, lastCell);
    const w = td.offsetWidth, h = td.offsetHeight, W = to.x + lastCell.offsetWidth - from.x, H = to.y + lastCell.offsetHeight - from.y;
    const r = td.getBoundingClientRect();
    const x = a.x - from.x, y = a.y - from.y;
    const [veils, ring] = light.children as unknown as [HTMLElement, HTMLElement];
    veils.style.cssText = `left:${from.x}px;top:${from.y}px;width:${W}px;height:${H}px`;
    // Four sheets as big as the grid, slid so that only the pointed-at row and column show between them.
    [[x - W, y - H], [x + w, y - H], [x - W, y + h], [x + w, y + h]].forEach(([dx, dy], i) => {
      (veils.children[i] as HTMLElement).style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    });
    ring.style.cssText = `width:${w - 2}px;height:${h}px;transform:translate3d(${a.x}px, ${a.y}px, 0)`;
    light.hidden = false;
    marks([tr, table.tHead!.rows[0].cells[at.col + 1]]);
    cardRef.current?.({ g, p, x: r.left + r.width / 2, y: r.top });
  }, []);
  const setProbe = useCallback((next: Probe) => {
    const was = probe.current;
    if (was === next || (was && next && was.row === next.row && was.col === next.col)) return;
    probe.current = next;
    if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; paint(); });
  }, [paint]);

  // Follow the square when the plan bar appears or the rows change order.
  useLayoutEffect(() => { if (probe.current) paint(); }, [paint, plan, rows, times, hours]);

  // A fixed card would drift away from its square when the page scrolls, so hide it instead.
  useEffect(() => {
    const hide = () => setProbe(null);
    addEventListener('scroll', hide, { passive: true });
    addEventListener('resize', hide);
    return () => {
      removeEventListener('scroll', hide); removeEventListener('resize', hide);
      cancelAnimationFrame(frame.current); frame.current = 0; clearTimeout(rest.current);
    };
  }, [setProbe]);

  const pointAt = (id: string) => {
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => onHover?.(id), HOVER_REST_MS);
  };

  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  const open = useCallback((id: string) => openRef.current(id), []);

  if (!allTimes.length) return null;

  const show = (row: number, col: number) => setProbe({ row, col });

  const move = (e: KeyboardEvent, row: number, col: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(rows[row], times[col]);
      return;
    }
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    let next: { row: number; col: number } | null = null;
    if (d[e.key]) next = { row: Math.max(0, Math.min(rows.length - 1, row + d[e.key][0])), col: Math.max(0, Math.min(times.length - 1, col + d[e.key][1])) };
    else if (e.key === 'Home') next = { row, col: 0 };
    else if (e.key === 'End') next = { row, col: times.length - 1 };
    else if (e.key === 'Escape') { setProbe(null); return; }
    if (!next) return;
    e.preventDefault();
    setFocus(next);
    tableRef.current?.querySelector<HTMLElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus();
  };

  const choose = (g: GroundStatus, t: string) => {
    setPlan({ groundId: g.id, time: t });
    onSelect(g.id);
  };

  const planned = (() => {
    if (!plan) return null;
    const g = grounds.find((x) => x.id === plan.groundId);
    const i = g?.forecast.findIndex((p) => p.time === plan.time) ?? -1;
    if (!g || i < 0) return null;
    const b = blockAt(g.forecast, i, hours) ?? blockAt(g.forecast, i, 1);
    return b && { g, ...b, band: bandFor(Math.round(b.avg)), notes: blockNotes(g.forecast.filter((p) => p.time >= b.start && p.time < b.end)) };
  })();

  const sortValue = typeof sort === 'object' ? 'hour' : sort;
  const legend = PM25_BANDS.map((b, i) => ({ ...b, from: i ? PM25_BANDS[i - 1].max + 1 : 0 }));

  return (
    <section className="haze" id="hours" aria-labelledby="haze-title">
      <div className="section-head">
        <h2 id="haze-title">{tr('The next 72 hours')}{cityChoice.city ? <span className="h2-city"> {tr('in {city}', { city: tr(cityChoice.city) })}</span> : null}</h2>
        <p>
          {tr("Each square is one hour of expected PM2.5. Outlines mark each ground's cleanest {n}-hour session in practice hours ({hours}), skipping hours with fog, rain or strong gusts; the heavy one is the best of them. Hatched squares are foggy. Point at or tap a square to read it, click it to plan a session there, or click an hour to rank grounds by it.", { n: hours, hours: practiceHoursText() })}
        </p>
      </div>

      <div className="haze-controls">
        <CityPicker {...cityChoice} />
        <div className="seg" role="group" aria-label={tr('Session length')}>
          <span className="seg-label">{tr('Session')}</span>
          {[1, 2, 3].map((h) => (
            <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)}>{hoursText(h)}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label={tr('Hours to show')}>
          <button type="button" aria-pressed={!practiceOnly} onClick={() => setPracticeOnly(false)}>{tr('All hours')}</button>
          <button type="button" aria-pressed={practiceOnly} onClick={() => setPracticeOnly(true)}>{tr('Practice hours only')}</button>
        </div>
        <label className="seg seg-select">
          <span className="seg-label">{tr('Sort by')}</span>
          <select
            value={sortValue}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'hour') setSort({ hour: typeof sort === 'object' ? sort.hour : (planned?.start ?? times[0]) });
              else setSort(v as SortKey);
            }}
          >
            <option value="rank">{tr('Rank right now')}</option>
            <option value="window">{tr('Best {n}-hour session', { n: hours })}</option>
            <option value="hour">{typeof sort === 'object' ? tr('Air at {when}', { when: `${shortDay(sort.hour)} ${hourIST(sort.hour)}` }) : tr('Air at a chosen hour')}</option>
          </select>
        </label>
      </div>
      <CityBadge city={cityChoice.city} n={grounds.length} onClear={() => cityChoice.onCity(null)} />
      {festivalsAhead.length > 0 && (
        <div className="haze-festival" role="note">
          <span aria-hidden="true">🎆</span>
          <span>
            {festivalsAhead.map(({ festival: f, starts }, i) => (
              <span key={f.id}>{i ? '; ' : ''}<b>{tr(f.name)}</b>, {dayIST(starts)}: {tr(f.why).replace(/[.।]$/, '').toLowerCase()}</span>
            ))}{tr('.')}{' '}
            {festivalsAhead.some((x) => Date.parse(x.starts) < Date.parse(allTimes[allTimes.length - 1]))
              ? tr('Those hours are raised in the forecast below (marked 🎆), because the air model does not include fireworks or bonfires.')
              : tr('Once it is within 72 hours, we raise the forecast for those hours, because the air model does not include fireworks or bonfires.')}
          </span>
        </div>
      )}

      {planned ? (
        <div className="haze-plan" role="status">
          <span className="haze-swatch" style={{ background: planned.band.color }} aria-hidden="true" />
          <span>
            {tr('Planned:')} <strong>{tr(planned.g.name)}, {tr('{day} {from} to {to}', { day: shortDay(planned.start), from: hourIST(planned.start), to: hourIST(planned.end) })}</strong>,{' '}
            {tr('about {pm} µg/m³, AQI {aqi} ({band}).', { pm: Math.round(planned.avg), aqi: aqiFromPm25(planned.avg), band: tr(planned.band.category) })}{!planned.practice && ` ${tr('Part of this is outside practice hours.')}`}
            {planned.notes.flags.length > 0 && <> <b className="haze-plan-wx">{planned.notes.flags.join(', ')}{tr('.')}</b></>}
            {planned.notes.festival && <> 🎆 {planned.notes.festival}</>}
          </span>
          <WhatsAppButton className="haze-plan-wa" href={whatsappLink(planned.g, planned.start, planned.end, planned.avg)} label={tr('Send on WhatsApp')} />
          <button type="button" className="haze-plan-clear" onClick={() => setPlan(null)}>{tr('Clear')}</button>
        </div>
      ) : (
        <div className="haze-plan haze-plan-empty" role="status">
          {tr('Click or tap a square to plan a {n}-hour session starting at that hour.', { n: hours })}
        </div>
      )}

      <div className="haze-scroll" onMouseLeave={() => { setProbe(null); clearTimeout(rest.current); onHover?.(null); }} onScroll={() => setProbe(null)}>
        <div className="haze-stage" ref={stageRef}>
        <table ref={tableRef} className="haze-grid"
          onMouseOver={(e) => {
            if (isScrolling()) return;
            const at = cellOf(e);
            if (at) show(at.row, at.col);
            const id = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]')?.dataset.id;
            if (id) pointAt(id); // the thin gaps between rows don't count as leaving
          }}
          onFocus={(e) => { const at = cellOf(e); if (at) { setFocus(at); show(at.row, at.col); } }}
          onBlur={(e) => { if (cellOf(e)) setProbe(null); }}
          onKeyDown={(e) => { const at = cellOf(e); if (at) move(e, at.row, at.col); }}
          onClick={(e) => { const at = cellOf(e); if (at) { show(at.row, at.col); choose(rows[at.row], times[at.col]); } }}>
          <caption className="sr-only">
            {tr('Expected PM2.5 by ground and hour. Arrow keys move between squares, Enter plans a session there, Escape hides the details.')}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="haze-ground-col">{cityChoice.city ? <span className="haze-city-head">{tr('{city} grounds', { city: tr(cityChoice.city) })}</span> : <span className="sr-only">{tr('Ground')}</span>}</th>
              {times.map((t, c) => {
                const m = meta.get(t)!;
                const h = m.hour;
                const newDay = c === 0 || meta.get(times[c - 1])!.day !== m.day;
                // Late in the evening the first day has only a few columns left: its name would run into the next
                // day's, so it is left out (the hours still say when it is).
                const nextDay = times.findIndex((x, k) => k > c && meta.get(x)!.day !== m.day);
                const dayFits = !(c === 0 && nextDay !== -1 && nextDay < DAY_LABEL_COLS);
                const sorted = typeof sort === 'object' && sort.hour === t;
                // A day starting near the right edge gets its label hung leftwards, inside the grid;
                // an hour label in the last column would be cut off, so it is left out.
                const dayAtEnd = newDay && c >= times.length - 5;
                const showHour = sorted || (h % 3 === 0 && c < times.length - 1);
                return (
                  <th key={t} scope="col" aria-sort={sorted ? 'ascending' : undefined}
                    style={{ zIndex: dayAtEnd ? 4 + times.length : 3 + times.length - c }} /* labels overhang to the right: earlier columns paint on top */
                    className={`haze-hour${newDay && dayFits ? ' haze-day' : ''}${dayAtEnd ? ' is-end' : ''}${sorted ? ' is-sorted' : ''}`}>
                    {newDay && dayFits ? <span className="haze-daylabel">{m.day}</span> : null}
                    <button type="button" className="haze-hour-btn" onClick={() => setSort({ hour: t })}
                      aria-label={tr('Rank grounds by air at {when}', { when: m.spoken })}>
                      {showHour ? m.axis : ''}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((g, r) => (
              <HazeRow key={g.id} g={g} r={r} times={times} meta={meta} win={windows.get(g.id) ?? null} best={g.id === overall}
                planStart={planned?.g.id === g.id ? planned.start : null} planEnd={planned?.g.id === g.id ? planned.end : null}
                selected={selected === g.id} hovered={hovered === g.id} starred={favs.includes(g.id)}
                tabCol={focus.row === r ? focus.col : -1} onOpen={open} />
            ))}
          </tbody>
        </table>
        <div ref={lightRef} hidden aria-hidden="true">
          <div className="haze-veils"><span /><span /><span /><span /></div>
          <span className="haze-ring" />
        </div>
        </div>
      </div>

      <ul className="haze-legend" aria-label={tr('PM2.5 bands, India National AQI')}>
        {legend.map((b) => (
          <li key={b.category}>
            <span className="haze-swatch" style={{ background: b.color }} aria-hidden="true" />
            {tr(b.category)} <span className="haze-legend-range">{Number.isFinite(b.max) ? `${b.from}–${b.max}` : `${b.from}+`} µg/m³ · AQI {aqiFromPm25(b.from)}–{Number.isFinite(b.max) ? aqiFromPm25(b.max) : 500}</span>
          </li>
        ))}
        <li><span className="haze-swatch wx-fog-swatch" aria-hidden="true" />{tr('Fog (under 1 km)')}</li>
        <li>🌧️ {flagText('rain')}</li>
        <li>💨 {flagText('gusts')} · 🍃 {flagText('windy')}</li>
        <li>🎆 {tr('Festival (fireworks, bonfires)')}</li>
      </ul>
      <p className="haze-aqi-note">{tr("AQI here is India's scale worked out from each hour's PM2.5. The official AQI averages a whole day and several pollutants, so it can differ.")}</p>
      <HazeCard ref={cardRef} />
    </section>
  );
});
