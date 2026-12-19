import { useFavourites } from '../site/account';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { CityBadge, CityPicker, type CityChoice } from './CityPicker';
import { aqiFromPm25, bandFor, PM25_BANDS } from '../../shared/aqi';
import { FESTIVALS, upcomingFestivals } from '../../shared/festivals';
import { blocksPractice, FLAG_TEXT, weatherFlags, weatherLine, type WeatherFlag } from '../../shared/weather';
import { blockNotes, whatsappLink } from '../share';
import { WhatsAppButton } from './WhatsAppButton';
import { PRACTICE_HOURS } from '../../shared/grounds';
import type { ForecastPoint, GroundStatus } from '../../shared/types';
import { axisIST, dayIST, hourIST, localHourIST as localHour, longDayIST as longDay, shortDayIST as shortDay, spokenIST as spokenHour } from '../format';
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

/** Where the pointed-at square is inside the grid, and the edges of the squares area. */
interface Spot { x: number; y: number; w: number; h: number; left: number; top: number; right: number; bottom: number }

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
const HazeRow = memo(function HazeRow({ g, r, times, meta, win, best, planStart, planEnd, selected, hovered, probed, starred, tabCol, onSelect }: {
  g: GroundStatus; r: number; times: string[]; meta: Meta; win: Block; best: boolean;
  planStart: string | null; planEnd: string | null; selected: boolean; hovered: boolean; probed: boolean; starred: boolean;
  /** The column whose square takes keyboard focus, or -1. */
  tabCol: number; onSelect: (id: string) => void;
}) {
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
          aria-label={`${g.name}, ${m.spoken}, ${Math.round(p.pm25)} micrograms, AQI ${aqiFromPm25(p.pm25)}, ${band.category}${weatherFlags(p).map((f) => `, ${FLAG_TEXT[f]}`).join('')}${p.festival ? ', festival' : ''}`}
        />
      );
    });
  }, [g, r, times, meta, win, best, planStart, planEnd, tabCol]);
  return (
    <tr data-id={g.id} className={`${probed ? 'is-row' : ''}${selected ? ' is-selected' : ''}${hovered ? ' is-hover' : ''}`}>
      <th scope="row" className="haze-ground-col">
        {starred && <span className="haze-star" title="Starred" aria-label="Starred">★</span>}
        <button type="button" className="link-button" data-name={g.name} aria-pressed={selected} onClick={() => onSelect(g.id)}>{g.name}</button>
      </th>
      {cells}
    </tr>
  );
});

/**
 * Grounds × next 72 hours, each cell tinted by the corrected forecast, with fog, wind, rain and festival marks.
 * Point at, tap or arrow-key through a cell to read it; click it to plan a session there.
 */
export const HazeTimeline = memo(function HazeTimeline({ cityChoice, grounds, groundId, selected, onSelect, hovered = null, onHover }: {
  cityChoice: CityChoice;
  grounds: GroundStatus[];
  groundId: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
}) {
  const favs = useFavourites();
  const [hours, setHours] = useState(2);
  const [practiceOnly, setPracticeOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('rank');
  const [probe, setProbe] = useState<Probe>(null);
  const [cardAt, setCardAt] = useState<{ x: number; y: number } | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [focus, setFocus] = useState({ row: 0, col: 0 });
  const [plan, setPlan] = useState<{ groundId: string; time: string } | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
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

  // Place the detail card after layout, so it follows the square even when the plan bar or row order changes.
  useLayoutEffect(() => {
    const el = probe && tableRef.current?.querySelector<HTMLElement>(`[data-cell="${probe.row}-${probe.col}"]`);
    const stage = stageRef.current;
    const body = tableRef.current?.tBodies[0];
    const name = body?.rows[0]?.cells[0];
    if (!el || !stage || !body || !name) { setCardAt(null); setSpot(null); return; }
    const r = el.getBoundingClientRect();
    setCardAt({ x: r.left + r.width / 2, y: r.top });
    const last = body.rows[body.rows.length - 1];
    const lastCell = last.cells[last.cells.length - 1];
    const at = placeIn(stage, el), end = placeIn(stage, lastCell), first = placeIn(stage, body.rows[0].cells[1]);
    setSpot({ ...at, w: el.offsetWidth, h: el.offsetHeight, left: first.x, top: first.y, right: end.x + lastCell.offsetWidth, bottom: end.y + lastCell.offsetHeight });
  }, [probe, plan, rows, practiceOnly, hours]);

  // A fixed card would drift away from its square when the page scrolls, so hide it instead.
  useEffect(() => {
    if (!probe) return;
    const hide = () => setProbe(null);
    addEventListener('scroll', hide, { passive: true });
    addEventListener('resize', hide);
    return () => { removeEventListener('scroll', hide); removeEventListener('resize', hide); };
  }, [probe]);

  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const select = useCallback((id: string) => selectRef.current(id), []);

  if (!allTimes.length) return null;

  // Same square as before: keep the same object, so nothing is drawn again.
  const show = (row: number, col: number) => setProbe((p) => (p?.row === row && p.col === col ? p : { row, col }));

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

  const card = (() => {
    if (!probe || !cardAt) return null;
    const g = rows[probe.row];
    const p = g && pmAt(g, times[probe.col]);
    if (!p) return null;
    const band = bandFor(Math.round(p.pm25));
    const flags = weatherFlags(p);
    const wx = weatherLine(p);
    const fest = p.festival ? FESTIVALS.find((f) => f.id === p.festival) : null;
    const W = 300;
    const left = Math.max(8, Math.min(cardAt.x - W / 2, window.innerWidth - W - 8));
    const above = cardAt.y > 220;
    return (
      <div className="haze-card" role="tooltip" style={{ left, width: W, ...(above ? { bottom: window.innerHeight - cardAt.y + 10 } : { top: cardAt.y + 42 }) }}>
        <strong className="haze-card-title">{g.name}</strong>
        <span className="haze-card-time">{dayIST(p.time)}, {hourIST(p.time)} IST</span>
        <span className="haze-card-value">
          <span className="haze-swatch" style={{ background: band.color }} aria-hidden="true" />
          <b>{Math.round(p.pm25)}</b> µg/m³ <span className="haze-card-aqi">AQI {aqiFromPm25(p.pm25)}</span> <span className="haze-card-cat">{band.category}</span>
        </span>
        {wx && <span className="haze-card-wx">{flags.length ? <b>{flags.map((f) => `${WX_ICON[f]} ${FLAG_TEXT[f]}`).join(', ')} · </b> : null}{wx}</span>}
        {fest && <span className="haze-card-fest">🎆 {fest.name}: {fest.why} We raised this hour by {Math.round(((p.festivalFactor ?? 1) - 1) * 100)}%.</span>}
        <span className="haze-card-model">Model said {Math.round(p.modelPm25)}; corrected against live readings{fest ? ' and the festival' : ''}.</span>
        <span className="haze-card-advice">{band.advice}</span>
      </div>
    );
  })();

  const sortValue = typeof sort === 'object' ? 'hour' : sort;
  const legend = PM25_BANDS.map((b, i) => ({ ...b, from: i ? PM25_BANDS[i - 1].max + 1 : 0 }));

  return (
    <section className="haze" id="hours" aria-labelledby="haze-title">
      <div className="section-head">
        <h2 id="haze-title">The next 72 hours{cityChoice.city ? <span className="h2-city"> in {cityChoice.city}</span> : null}</h2>
        <p>
          Each square is one hour of expected PM2.5. Outlines mark each ground's cleanest {hours}-hour session in practice hours
          ({PRACTICE_HOURS.start} am to {PRACTICE_HOURS.end - 12} pm), skipping hours with fog, rain or strong gusts; the heavy one is the best
          of them. Hatched squares are foggy. Point at or tap a square to read it, click it to plan a session there, or click an hour to rank grounds by it.
        </p>
      </div>

      <div className="haze-controls">
        <CityPicker {...cityChoice} />
        <div className="seg" role="group" aria-label="Session length">
          <span className="seg-label">Session</span>
          {[1, 2, 3].map((h) => (
            <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)}>{h} h</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Hours to show">
          <button type="button" aria-pressed={!practiceOnly} onClick={() => setPracticeOnly(false)}>All hours</button>
          <button type="button" aria-pressed={practiceOnly} onClick={() => setPracticeOnly(true)}>Practice hours only</button>
        </div>
        <label className="seg seg-select">
          <span className="seg-label">Sort by</span>
          <select
            value={sortValue}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'hour') setSort({ hour: typeof sort === 'object' ? sort.hour : (planned?.start ?? times[0]) });
              else setSort(v as SortKey);
            }}
          >
            <option value="rank">Rank right now</option>
            <option value="window">Best {hours}-hour session</option>
            <option value="hour">{typeof sort === 'object' ? `Air at ${shortDay(sort.hour)} ${hourIST(sort.hour)}` : 'Air at a chosen hour'}</option>
          </select>
        </label>
      </div>
      <CityBadge city={cityChoice.city} n={grounds.length} onClear={() => cityChoice.onCity(null)} />
      {festivalsAhead.length > 0 && (
        <div className="haze-festival" role="note">
          <span aria-hidden="true">🎆</span>
          <span>
            {festivalsAhead.map(({ festival: f, starts }, i) => (
              <span key={f.id}>{i ? '; ' : ''}<b>{f.name}</b>, {dayIST(starts)}: {f.why.replace(/\.$/, '').toLowerCase()}</span>
            ))}.{' '}
            {festivalsAhead.some((x) => Date.parse(x.starts) < Date.parse(allTimes[allTimes.length - 1]))
              ? 'Those hours are raised in the forecast below (marked 🎆), because the air model does not include fireworks or bonfires.'
              : 'Once it is within 72 hours, we raise the forecast for those hours, because the air model does not include fireworks or bonfires.'}
          </span>
        </div>
      )}

      {planned ? (
        <div className="haze-plan" role="status">
          <span className="haze-swatch" style={{ background: planned.band.color }} aria-hidden="true" />
          <span>
            Planned: <strong>{planned.g.name}, {shortDay(planned.start)} {hourIST(planned.start)} to {hourIST(planned.end)}</strong>, about{' '}
            {Math.round(planned.avg)} µg/m³, AQI {aqiFromPm25(planned.avg)} ({planned.band.category}).{!planned.practice && ' Part of this is outside practice hours.'}
            {planned.notes.flags.length > 0 && <> <b className="haze-plan-wx">{planned.notes.flags.join(', ')}.</b></>}
            {planned.notes.festival && <> 🎆 {planned.notes.festival}</>}
          </span>
          <WhatsAppButton className="haze-plan-wa" href={whatsappLink(planned.g, planned.start, planned.end, planned.avg)} label="Send on WhatsApp" />
          <button type="button" className="haze-plan-clear" onClick={() => setPlan(null)}>Clear</button>
        </div>
      ) : (
        <div className="haze-plan haze-plan-empty" role="status">
          Click or tap a square to plan a {hours}-hour session starting at that hour.
        </div>
      )}

      <div className="haze-scroll" onMouseLeave={() => { setProbe(null); onHover?.(null); }} onScroll={() => setProbe(null)}>
        <div className="haze-stage" ref={stageRef}>
        <table ref={tableRef} className="haze-grid"
          onMouseOver={(e) => {
            if (isScrolling()) return;
            const at = cellOf(e);
            if (at) show(at.row, at.col);
            onHover?.((e.target as HTMLElement).closest<HTMLElement>('tr[data-id]')?.dataset.id ?? null);
          }}
          onFocus={(e) => { const at = cellOf(e); if (at) { setFocus(at); show(at.row, at.col); } }}
          onBlur={(e) => { if (cellOf(e)) setProbe(null); }}
          onKeyDown={(e) => { const at = cellOf(e); if (at) move(e, at.row, at.col); }}
          onClick={(e) => { const at = cellOf(e); if (at) { show(at.row, at.col); choose(rows[at.row], times[at.col]); } }}>
          <caption className="sr-only">
            Expected PM2.5 by ground and hour. Arrow keys move between squares, Enter plans a session there, Escape hides the details.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="haze-ground-col">{cityChoice.city ? <span className="haze-city-head">{cityChoice.city} grounds</span> : <span className="sr-only">Ground</span>}</th>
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
                    className={`haze-hour${newDay && dayFits ? ' haze-day' : ''}${dayAtEnd ? ' is-end' : ''}${probe?.col === c ? ' is-col' : ''}${sorted ? ' is-sorted' : ''}`}>
                    {newDay && dayFits ? <span className="haze-daylabel">{m.day}</span> : null}
                    <button type="button" className="haze-hour-btn" onClick={() => setSort({ hour: t })}
                      aria-label={`Rank grounds by air at ${m.spoken}`}>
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
                selected={selected === g.id} hovered={hovered === g.id} probed={probe?.row === r} starred={favs.includes(g.id)}
                tabCol={focus.row === r ? focus.col : -1} onSelect={select} />
            ))}
          </tbody>
        </table>
        {spot && (
          <div aria-hidden="true">
            {/* Four veils fade everything except the pointed-at row and column. */}
            <span className="haze-veil" style={{ left: spot.left, top: spot.top, width: spot.x - spot.left, height: spot.y - spot.top }} />
            <span className="haze-veil" style={{ left: spot.x + spot.w, top: spot.top, width: spot.right - spot.x - spot.w, height: spot.y - spot.top }} />
            <span className="haze-veil" style={{ left: spot.left, top: spot.y + spot.h, width: spot.x - spot.left, height: spot.bottom - spot.y - spot.h }} />
            <span className="haze-veil" style={{ left: spot.x + spot.w, top: spot.y + spot.h, width: spot.right - spot.x - spot.w, height: spot.bottom - spot.y - spot.h }} />
            <span className="haze-ring" style={{ left: spot.x, top: spot.y, width: spot.w - 2, height: spot.h }} />
          </div>
        )}
        </div>
      </div>

      <ul className="haze-legend" aria-label="PM2.5 bands, India National AQI">
        {legend.map((b) => (
          <li key={b.category}>
            <span className="haze-swatch" style={{ background: b.color }} aria-hidden="true" />
            {b.category} <span className="haze-legend-range">{Number.isFinite(b.max) ? `${b.from}–${b.max}` : `${b.from}+`} µg/m³ · AQI {aqiFromPm25(b.from)}–{Number.isFinite(b.max) ? aqiFromPm25(b.max) : 500}</span>
          </li>
        ))}
        <li><span className="haze-swatch wx-fog-swatch" aria-hidden="true" />Fog (under 1 km)</li>
        <li>🌧️ Rain likely</li>
        <li>💨 Strong gusts · 🍃 Windy</li>
        <li>🎆 Festival (fireworks, bonfires)</li>
      </ul>
      <p className="haze-aqi-note">AQI here is India's scale worked out from each hour's PM2.5. The official AQI averages a whole day and several pollutants, so it can differ.</p>
      {card}
    </section>
  );
});
