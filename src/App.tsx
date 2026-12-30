import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { bandFor, PM25_BANDS } from '../shared/aqi';
import { formatWindowIST, recommend } from '../shared/pipeline';
import { CITIES, cityOf, type City } from './cities';
import type { CityChoice } from './components/CityPicker';
import { WhatsAppButton } from './components/WhatsAppButton';
import { blockNotes, whatsappLink } from './share';
import { aqiFromPm25 } from '../shared/aqi';
import { AlertForm } from './components/AlertForm';
import { Explainer } from './components/Explainer';
import { HazeTimeline } from './components/HazeTimeline';
import { AccuracyPanel } from './components/AccuracyPanel';
import { kmText, useNearMe } from './nearMe';
import { glideTo } from './site/smoothScroll';
import { pinFavourites, useFavourites } from './site/account';
import { haversineKm } from '../shared/geo';
import { fieldOf } from './metro';
import { Scorecard } from './components/Scorecard';
import { StationList } from './components/StationList';
import { ago, dayIST, fmt, hourIST, timeIST } from './format';
import { t } from './i18n';
import { windowText } from './wording';
import { SiteFooter } from './site/SiteFooter';
import { SiteNav } from './site/SiteNav';
import { useCountUp } from './site/useCountUp';
import { useInView } from './site/useInView';
import { useStatus } from './site/useStatus';

// Leaflet and the map load only when the map nears the screen.
const GroundMap = lazy(() => import('./components/GroundMap').then((m) => ({ default: m.GroundMap })));

function MapSlot(props: ComponentProps<typeof GroundMap>) {
  const [ref, nearby] = useInView<HTMLDivElement>('800px 0px');
  // Mount it while the browser is idle after the page settles, so the one-off cost of building the
  // map never lands in the middle of a scroll; coming near it first also mounts it.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = ric(() => setIdle(true), { timeout: 2500 });
    return () => cancel(id);
  }, []);
  const near = nearby || idle;
  const placeholder = <div className="map-placeholder" aria-hidden="true" />;
  return (
    <div id="map" ref={ref}>
      {near ? <Suspense fallback={placeholder}><GroundMap {...props} /></Suspense> : placeholder}
    </div>
  );
}

/** A reload starts fresh: at the top of the page, with no ground selected. Links with ?ground=… still open that ground. */
const isReload = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
history.scrollRestoration = isReload ? 'manual' : 'auto';
const initialGround = () => (isReload ? null : new URLSearchParams(location.search).get('ground'));
const initialCity = (): City | null => { const c = new URLSearchParams(location.search).get('city'); return (CITIES as readonly string[]).includes(c ?? '') ? (c as City) : null; };

/** "Near me" looks for the best bet among grounds this close (straight line). */
const NEAR_KM = 10;

export default function App() {
  const { state, error } = useStatus();
  const [selected, setSelected] = useState<string | null>(initialGround);
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [bandFilter, setBandFilter] = useState<string | null>(null);
  const [solidOnly, setSolidOnly] = useState(false);
  const [city, setCity] = useState<City | null>(initialCity);
  const near = useNearMe();
  const favs = useFavourites();

  const data = state?.data;
  const allRanked = useMemo(() => (data ? [...data.grounds].sort((a, b) => a.rank - b.rank) : []), [data]);
  // A city narrows everything on the page: the pick, the grid, the scorecard, the map and the alerts.
  // Within a city the grounds are renumbered 1, 2, 3… so the list, grid and map pins read as that city's ranking.
  const ranked = useMemo(() => (city ? allRanked.filter((g) => cityOf(g.id) === city).map((g, i) => ({ ...g, rank: i + 1 })) : allRanked), [allRanked, city]);
  const cityCounts = useMemo(() => CITIES.map((c) => ({ c, n: allRanked.filter((g) => cityOf(g.id) === c).length })).filter((x) => x.n), [allRanked]);
  const cityChoice: CityChoice = useMemo(() => ({ city, counts: cityCounts, total: allRanked.length, onCity: setCity }), [city, cityCounts, allRanked.length]);
  const visible = useMemo(() => ranked.filter((g) => {
    if (query && !`${g.name} ${g.campus} ${t(g.name)} ${t(g.campus)}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (bandFilter && bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25)).category !== bandFilter) return false;
    if (solidOnly && g.estimate.confidenceLabel !== 'high') return false;
    return true;
  }), [ranked, query, bandFilter, solidOnly]);
  const dimmed = useMemo(() => (visible.length === ranked.length ? null : new Set(visible.map((g) => g.id))), [visible, ranked]);
  // Near me: straight-line distance from the player to each ground's field, and the lists ordered nearest first.
  const distances = useMemo(() => {
    const here = near.here;
    if (!here) return null;
    return new Map(allRanked.map((g) => { const [lat, lon] = fieldOf(g); return [g.id, haversineKm(here.lat, here.lon, lat, lon)]; }));
  }, [near.here, allRanked]);
  // Starred grounds stay pinned to the top, whichever order the rest are in.
  const shown = useMemo(() => pinFavourites(distances ? [...visible].sort((a, b) => distances.get(a.id)! - distances.get(b.id)!) : visible, favs), [visible, distances, favs]);
  const nearest = distances ? Math.min(...distances.values()) : null;

  // Arriving with ?ground=… (from the landing page or a shared link): bring that ground's row into view once, not
  // again each time fresh readings land.
  const arriving = useRef(initialGround());
  useEffect(() => {
    const id = arriving.current;
    if (!id || !data) return;
    arriving.current = null;
    requestAnimationFrame(() => document.getElementById(`score-${id}`)?.scrollIntoView({ block: 'center' }));
  }, [data]);

  // A ground's name in the 72-hour grid: open its details in the list below and scroll there. The scroll waits for
  // the render, because opening one ground closes another and moves the rows.
  const [goTo, setGoTo] = useState<{ id: string } | null>(null);
  const openGround = (id: string) => { setSelected(id); setGoTo({ id }); };
  useEffect(() => {
    const row = goTo && document.getElementById(`score-${goTo.id}`);
    if (!row) return;
    glideTo(row);
    row.querySelector<HTMLElement>('.score-hit')?.focus({ preventScroll: true });
  }, [goTo]);

  // Keep the address in step with the selection so it can be shared.
  useEffect(() => {
    const url = new URL(location.href);
    if (selected) url.searchParams.set('ground', selected); else url.searchParams.delete('ground');
    if (city) url.searchParams.set('city', city); else url.searchParams.delete('city');
    history.replaceState(null, '', url);
  }, [selected, city]);

  // A selected ground from another city would be invisible: let go of it.
  useEffect(() => {
    if (city && selected && cityOf(selected) !== city) setSelected(null);
  }, [city]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !state) return <Shell><p className="notice notice-error">{error}</p></Shell>;
  if (!state || !data) return <Shell><p className="loading">{t('Reading the stations…')}</p></Shell>;

  const { demo } = state;
  const showing = visible.length === ranked.length ? t('Showing all {n} grounds', { n: ranked.length }) : t('Showing {n} of {total} grounds', { n: visible.length, total: ranked.length });
  // Across the NCR the service's own pick; within a city, the same rule applied to that city's grounds.
  // Near me: the same rule, among grounds within 10 km (or the 3 nearest, if fewer are that close).
  const nearPool = distances ? (() => {
    const byKm = [...ranked].sort((a, b) => distances.get(a.id)! - distances.get(b.id)!);
    const within = byKm.filter((g) => distances.get(g.id)! <= NEAR_KM);
    return within.length >= 3 ? within : byKm.slice(0, 3);
  })() : null;
  const rec = nearPool ? recommend(nearPool, (w) => formatWindowIST(w)) : city ? recommend(ranked, (w) => formatWindowIST(w)) : data.recommendation;
  const nearAll = nearPool ? nearPool.every((g) => distances!.get(g.id)! <= NEAR_KM) : false;
  const recGround = data.grounds.find((g) => g.id === rec.groundId);
  const sel = ranked.find((g) => g.id === selected) ?? null;
  const bandsNow = PM25_BANDS.map((b) => ({
    ...b, count: ranked.filter((g) => bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25)).category === b.category).length,
  })).filter((b) => b.count);

  const lead = !nearPool ? t('Best bet for practice') : nearAll ? t('Best bet for practice within {km} km of you', { km: NEAR_KM }) : t('Best bet for practice near you');
  const nowVars = { pm: Math.round(recGround?.estimate.pm25 ?? 0), band: t(recGround?.category ?? '').toLowerCase() };
  const recNotes = recGround && rec.window ? blockNotes(recGround.forecast.filter((p) => p.time >= rec.window!.start && p.time < rec.window!.end)) : null;

  return (
    <Shell>
      <p className="planner-status">
        <span className="live-dot" aria-hidden="true" />
        {demo ? t('Sample data from {time} from {n} stations across Delhi NCR', { time: timeIST(data.generatedAt), n: data.stations.length })
          : data.lastRunAt ? t('Updated {ago} from {n} stations across Delhi NCR', { ago: ago(data.lastRunAt), n: data.stations.length })
          : t('Not updated yet')}
      </p>

      <section className="board" id="pick" aria-live="polite" aria-labelledby="board-title">
        <div className="board-main">
          <p className="board-lead">
            {city ? t('{lead} in {city}', { lead, city: t(city) }) : lead}
          </p>
          <h1 className="board-ground" id="board-title">{recGround ? t(recGround.name) : t('No clear pick yet')}</h1>
          {rec.window && <p className="board-when">{windowText(rec.window)}</p>}
          {distances && recGround && <p className="board-dist">📍 {t('{km} from you, in a straight line', { km: kmText(distances.get(recGround.id)!) })}</p>}
        </div>
        {recGround && (
          <div className="board-plates">
            <Plate label={t('PM2.5 now')} value={recGround.estimate.pm25} />
            {rec.window && <Plate label={t('In the window')} value={rec.window.avgPm25} />}
          </div>
        )}
        {recGround && (
          <p className="board-why">
            {rec.window
              ? `${t('The forecast, corrected against live readings, expects PM2.5 around {pm} µg/m³ then ({band}).', { pm: Math.round(rec.window.avgPm25), band: t(rec.window.category).toLowerCase() })} `
              : ''}
            {(recGround.estimate.confidenceLabel === 'high' ? t('Right now it reads {pm} µg/m³ ({band}), and we trust that reading well.', nowVars)
              : recGround.estimate.confidenceLabel === 'medium' ? t('Right now it reads {pm} µg/m³ ({band}), and we trust that reading moderately.', nowVars)
              : t('Right now it reads {pm} µg/m³ ({band}), and we trust that reading only a little.', nowVars))}{' '}
            {t(recGround.advice)}
            {recNotes?.weather && <span className="board-wx"> {t('Weather then: {weather}.', { weather: recNotes.weather })}</span>}
            {rec.window?.weatherIgnored && <span className="board-wx"> {t('Every cleaner slot has fog, rain or strong gusts forecast, so this one is picked on air alone{flags}.', { flags: recNotes?.flags.length ? ` (${recNotes.flags.join(', ').toLowerCase()})` : '' })}</span>}
            {recNotes?.festival && <span className="board-wx"> 🎆 {recNotes.festival}</span>}
          </p>
        )}
        {recGround && (
          <div className="board-actions">
            <button type="button" className="pill pill-light" onClick={() => setSelected(recGround.id)}>{t('Show this ground')}</button>
            {rec.window && <WhatsAppButton href={whatsappLink(recGround, rec.window.start, rec.window.end, rec.window.avgPm25)} />}
          </div>
        )}
        {error && <p className="notice notice-error">{t("Couldn't refresh: {error}", { error })}</p>}
      </section>

      <div className="filters" role="search" aria-label={t('Filter grounds')}>
        <div className="near-row">
          {near.status === 'on' ? (
            <button type="button" className="chip-btn near-btn" aria-pressed="true" onClick={near.off}>
              <span aria-hidden="true">📍</span> {t('Nearest first')} <span className="near-off">{t('Turn off')}</span>
            </button>
          ) : (
            <button type="button" className="chip-btn near-btn" aria-pressed="false" onClick={near.ask} disabled={near.status === 'asking'}>
              <span aria-hidden="true">📍</span> {near.status === 'asking' ? t('Finding you…') : t('Near me')}
            </button>
          )}
          {near.status === 'denied' && <span className="near-note">{t("Location is blocked for this site. Allow it in your browser's site settings to sort by distance.")}</span>}
          {near.status === 'unavailable' && <span className="near-note">{t("Couldn't get your location. Try again in a moment.")}</span>}
          {near.status === 'on' && nearest != null && nearest > 60 && <span className="near-note">{t('You seem to be outside Delhi NCR; distances are from where you are.')}</span>}
          {near.status === 'on' && <span className="near-note near-private">{t('Your location stays on this device.')}</span>}
        </div>
        <label className="search">
          <span className="sr-only">{t('Find a ground')}</span>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M13 13l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Find a ground or campus')} />
        </label>
        <div className="chip-row" role="group" aria-label={t('Air quality now')}>
          <button type="button" className="chip-btn" aria-pressed={!bandFilter} onClick={() => setBandFilter(null)}>{t('All {n}', { n: ranked.length })}</button>
          {bandsNow.map((b) => (
            <button key={b.category} type="button" className="chip-btn" aria-pressed={bandFilter === b.category}
              onClick={() => setBandFilter(bandFilter === b.category ? null : b.category)}>
              <span className="dot" style={{ background: b.color }} aria-hidden="true" />{t(b.category)} {b.count}
            </button>
          ))}
          <button type="button" className="chip-btn" aria-pressed={solidOnly} onClick={() => setSolidOnly(!solidOnly)}>{t('Solid data only')}</button>
        </div>
        <p className="filters-count" aria-live="polite">
          {city ? t('{lead} in {city}', { lead: showing, city: t(city) }) : showing}
          {visible.length !== ranked.length && (
            <button type="button" className="text-btn" onClick={() => { setQuery(''); setBandFilter(null); setSolidOnly(false); }}>{t('Show all')}</button>
          )}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="empty">{t('No ground matches. Clear the search or pick another band to see grounds again.')}</p>
      ) : (
        <>
          <HazeTimeline cityChoice={cityChoice} grounds={shown} groundId={rec.groundId} selected={selected} onSelect={setSelected} onOpen={openGround}
            hovered={hovered} onHover={setHovered} />
          <Scorecard grounds={shown} distances={distances} selected={selected} onSelect={setSelected} hovered={hovered} onHover={setHovered} />
        </>
      )}

      <AccuracyPanel accuracy={data.accuracy} />

      <section className="split">
        <MapSlot cityChoice={cityChoice} you={near.here} grounds={ranked} stations={data.stations} selected={selected} onSelect={setSelected}
          hovered={hovered} onHover={setHovered} dimmed={dimmed} />
        <StationList stations={data.stations} grounds={ranked} selected={selected} />
      </section>

      <section className="split split-even" id="alerts">
        <div className="card"><AlertForm grounds={ranked} /></div>
        <Explainer />
      </section>

      {sel && (
        <aside className="selbar" aria-label={t('Selected ground')}>
          <span className="dot" style={{ background: bandFor(sel.estimate.pm25 == null ? null : Math.round(sel.estimate.pm25)).color }} aria-hidden="true" />
          <span className="selbar-text">
            <strong>{t(sel.name)}</strong>
            <span>
              {sel.bestWindow
                ? t('{pm} µg/m³ now, best {when}', { pm: fmt(sel.estimate.pm25), when: `${dayIST(sel.bestWindow.start)} ${hourIST(sel.bestWindow.start)}–${hourIST(sel.bestWindow.end)}` })
                : t('{pm} µg/m³ now', { pm: fmt(sel.estimate.pm25) })}
            </span>
          </span>
          <a className="pill pill-light selbar-btn" href={`#score-${sel.id}`} onClick={(e) => { e.preventDefault(); openGround(sel.id); }}>{t('Details')}</a>
          <a className="pill pill-light selbar-btn" href="#map">{t('Map')}</a>
          <button type="button" className="selbar-close" onClick={() => setSelected(null)} aria-label={t('Clear selection')}>×</button>
        </aside>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteNav page="planner" />
      <main className="shell">{children}</main>
      <SiteFooter />
    </>
  );
}

/** A white tin number plate, like the ones hung on a manual scoreboard. Counts up when data arrives. */
function Plate({ label, value }: { label: string; value: number | null | undefined }) {
  const band = bandFor(value == null ? null : Math.round(value));
  const shown = useCountUp(value == null ? null : Math.round(value));
  return (
    <div className="plate" style={{ ['--band' as string]: band.color }}>
      <span className="plate-value">{shown == null ? '–' : Math.round(shown)}</span>
      <span className="plate-label">{label}<br />{t(band.category).toLowerCase()}{value != null && <span className="plate-aqi">AQI {aqiFromPm25(value)}</span>}</span>
    </div>
  );
}
