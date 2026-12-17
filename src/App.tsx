import { lazy, Suspense, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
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
import { pinFavourites, useFavourites } from './site/account';
import { haversineKm } from '../shared/geo';
import { fieldOf } from './metro';
import { Scorecard } from './components/Scorecard';
import { StationList } from './components/StationList';
import { ago, dayIST, fmt, hourIST, timeIST } from './format';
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

const initialGround = () => new URLSearchParams(location.search).get('ground');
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
    if (query && !`${g.name} ${g.campus}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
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

  // Arriving from the landing page with ?ground=…: bring that ground's row into view once.
  useEffect(() => {
    const id = initialGround();
    if (!id || !data) return;
    requestAnimationFrame(() => document.getElementById(`score-${id}`)?.scrollIntoView({ block: 'center' }));
  }, [data]);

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
  if (!state || !data) return <Shell><p className="loading">Reading the stations…</p></Shell>;

  const { demo } = state;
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

  const recNotes = recGround && rec.window ? blockNotes(recGround.forecast.filter((p) => p.time >= rec.window!.start && p.time < rec.window!.end)) : null;

  return (
    <Shell>
      <p className="planner-status">
        <span className="live-dot" aria-hidden="true" />
        {demo ? `Sample data from ${timeIST(data.generatedAt)}` : `Updated ${data.lastRunAt ? ago(data.lastRunAt) : 'never'}`}{' '}
        from {data.stations.length} stations across Delhi NCR
      </p>

      <section className="board" id="pick" aria-live="polite" aria-labelledby="board-title">
        <div className="board-main">
          <p className="board-lead">
            Best bet for practice{nearPool ? (nearAll ? ` within ${NEAR_KM} km of you` : ' near you') : ''}{city ? ` in ${city}` : ''}
          </p>
          <h1 className="board-ground" id="board-title">{recGround ? recGround.name : 'No clear pick yet'}</h1>
          {rec.window && <p className="board-when">{rec.headline.split(', ')[1]?.split(' (')[0]}</p>}
          {distances && recGround && <p className="board-dist">📍 {kmText(distances.get(recGround.id)!)} from you, in a straight line</p>}
        </div>
        {recGround && (
          <div className="board-plates">
            <Plate label="PM2.5 now" value={recGround.estimate.pm25} />
            {rec.window && <Plate label="In the window" value={rec.window.avgPm25} />}
          </div>
        )}
        {recGround && (
          <p className="board-why">
            {rec.window
              ? `The forecast, corrected against live readings, expects PM2.5 around ${Math.round(rec.window.avgPm25)} µg/m³ then (${rec.window.category.toLowerCase()}). `
              : ''}
            Right now it reads {Math.round(recGround.estimate.pm25 ?? 0)} µg/m³ ({recGround.category.toLowerCase()}), and we trust that reading{' '}
            {recGround.estimate.confidenceLabel === 'high' ? 'well' : recGround.estimate.confidenceLabel === 'medium' ? 'moderately' : 'only a little'}.{' '}
            {recGround.advice}
            {recNotes?.weather && <span className="board-wx"> Weather then: {recNotes.weather}.</span>}
            {rec.window?.weatherIgnored && <span className="board-wx"> Every cleaner slot has fog, rain or strong gusts forecast, so this one is picked on air alone{recNotes?.flags.length ? ` (${recNotes.flags.join(', ').toLowerCase()})` : ''}.</span>}
            {recNotes?.festival && <span className="board-wx"> 🎆 {recNotes.festival}</span>}
          </p>
        )}
        {recGround && (
          <div className="board-actions">
            <button type="button" className="pill pill-light" onClick={() => setSelected(recGround.id)}>Show this ground</button>
            {rec.window && <WhatsAppButton href={whatsappLink(recGround, rec.window.start, rec.window.end, rec.window.avgPm25)} />}
          </div>
        )}
        {error && <p className="notice notice-error">Couldn't refresh: {error}</p>}
      </section>

      <div className="filters" role="search" aria-label="Filter grounds">
        <div className="near-row">
          {near.status === 'on' ? (
            <button type="button" className="chip-btn near-btn" aria-pressed="true" onClick={near.off}>
              <span aria-hidden="true">📍</span> Nearest first <span className="near-off">Turn off</span>
            </button>
          ) : (
            <button type="button" className="chip-btn near-btn" aria-pressed="false" onClick={near.ask} disabled={near.status === 'asking'}>
              <span aria-hidden="true">📍</span> {near.status === 'asking' ? 'Finding you…' : 'Near me'}
            </button>
          )}
          {near.status === 'denied' && <span className="near-note">Location is blocked for this site. Allow it in your browser's site settings to sort by distance.</span>}
          {near.status === 'unavailable' && <span className="near-note">Couldn't get your location. Try again in a moment.</span>}
          {near.status === 'on' && nearest != null && nearest > 60 && <span className="near-note">You seem to be outside Delhi NCR; distances are from where you are.</span>}
          {near.status === 'on' && <span className="near-note near-private">Your location stays on this device.</span>}
        </div>
        <label className="search">
          <span className="sr-only">Find a ground</span>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M13 13l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a ground or campus" />
        </label>
        <div className="chip-row" role="group" aria-label="Air quality now">
          <button type="button" className="chip-btn" aria-pressed={!bandFilter} onClick={() => setBandFilter(null)}>All {ranked.length}</button>
          {bandsNow.map((b) => (
            <button key={b.category} type="button" className="chip-btn" aria-pressed={bandFilter === b.category}
              onClick={() => setBandFilter(bandFilter === b.category ? null : b.category)}>
              <span className="dot" style={{ background: b.color }} aria-hidden="true" />{b.category} {b.count}
            </button>
          ))}
          <button type="button" className="chip-btn" aria-pressed={solidOnly} onClick={() => setSolidOnly(!solidOnly)}>Solid data only</button>
        </div>
        <p className="filters-count" aria-live="polite">
          {visible.length === ranked.length ? `Showing all ${ranked.length} grounds` : `Showing ${visible.length} of ${ranked.length} grounds`}{city ? ` in ${city}` : ''}
          {visible.length !== ranked.length && (
            <button type="button" className="text-btn" onClick={() => { setQuery(''); setBandFilter(null); setSolidOnly(false); }}>Show all</button>
          )}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="empty">No ground matches. Clear the search or pick another band to see grounds again.</p>
      ) : (
        <>
          <HazeTimeline cityChoice={cityChoice} grounds={shown} window={rec.window} groundId={rec.groundId} selected={selected} onSelect={setSelected}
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
        <aside className="selbar" aria-label="Selected ground">
          <span className="dot" style={{ background: bandFor(sel.estimate.pm25 == null ? null : Math.round(sel.estimate.pm25)).color }} aria-hidden="true" />
          <span className="selbar-text">
            <strong>{sel.name}</strong>
            <span>
              {fmt(sel.estimate.pm25)} µg/m³ now
              {sel.bestWindow ? `, best ${dayIST(sel.bestWindow.start)} ${hourIST(sel.bestWindow.start)}–${hourIST(sel.bestWindow.end)}` : ''}
            </span>
          </span>
          <a className="pill pill-light selbar-btn" href={`#score-${sel.id}`}>Details</a>
          <a className="pill pill-light selbar-btn" href="#map">Map</a>
          <button type="button" className="selbar-close" onClick={() => setSelected(null)} aria-label="Clear selection">×</button>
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
      <span className="plate-label">{label}<br />{band.category.toLowerCase()}{value != null && <span className="plate-aqi">AQI {aqiFromPm25(value)}</span>}</span>
    </div>
  );
}
