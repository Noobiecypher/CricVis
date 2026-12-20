import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { bandFor, PM25_BANDS } from '../../shared/aqi';
import type { GroundStatus, StationReading } from '../../shared/types';
import { ago, fmt, freshness } from '../format';
import { LineDots, metroText } from './GroundTravel';
import { CityBadge, CityPicker, type CityChoice } from './CityPicker';
import { NEAREST_METRO, fieldOf, mapsLinks } from '../metro';
import { isScrolling, prefersReducedMotion } from '../site/scrolling';
import { SmogLayer } from './smogLayer';
import { k, t } from '../i18n';

const OPACITY = { fresh: 0.95, ageing: 0.6, stale: 0.3 } as const;
const CONF = { high: k('Solid confidence'), medium: k('Patchy confidence'), low: k('Thin confidence'), none: k('No confidence') } as const;
// On touch screens one finger keeps scrolling the page; two fingers move and zoom the map.
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const groundBounds = (grounds: GroundStatus[]) => L.latLngBounds(grounds.map((g) => [g.lat, g.lon] as [number, number]));
const colourOf = (pm: number | null | undefined) => bandFor(pm == null ? null : Math.round(pm)).color;

/** Numbered pin for a ground, coloured by its air now. */
function pin(rank: number, color: string, hot: boolean, faded: boolean) {
  return L.divIcon({
    className: 'pin-wrap',
    html: `<span class="pin${hot ? ' is-hot' : ''}${faded ? ' is-faded' : ''}" style="--band:${color}"><b>${rank}</b></span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    tooltipAnchor: [0, -40],
    popupAnchor: [0, -38],
  });
}

/** The player and the four grounds nearest them. */
function nearBounds(you: { lat: number; lon: number }, grounds: GroundStatus[]) {
  const byKm = [...grounds].sort((a, b) => Math.hypot(a.lat - you.lat, a.lon - you.lon) - Math.hypot(b.lat - you.lat, b.lon - you.lon)).slice(0, 4);
  return L.latLngBounds([[you.lat, you.lon], ...byKm.map((g) => [g.lat, g.lon] as [number, number])]);
}

/** Map behaviour that needs the Leaflet instance: fit, fly-to, smog layer, polite wheel zoom. */
function Controller({ grounds, stations, selected, smog, you }: { grounds: GroundStatus[]; stations: StationReading[]; selected: string | null; smog: boolean; you: { lat: number; lon: number } | null }) {
  const map = useMap();

  // Near me switched on: show the player and the few grounds closest to them.
  const youRef = useRef(you);
  youRef.current = you;
  useEffect(() => {
    if (!you) return;
    const b = nearBounds(you, grounds);
    const opts = { padding: [48, 48] as [number, number], maxZoom: 13 };
    if (prefersReducedMotion()) map.fitBounds(b, opts); else map.flyToBounds(b, { ...opts, duration: 0.8 });
  }, [you?.lat, you?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  const layer = useMemo(() => new SmogLayer(), []);

  useEffect(() => { layer.setStations(stations); }, [layer, stations]);
  useEffect(() => {
    if (smog) layer.addTo(map); else layer.remove();
    return () => { layer.remove(); };
  }, [smog, layer, map]);

  // The page keeps the wheel. Zoom with Ctrl/⌘ + wheel or a trackpad pinch, or click the map first.
  useEffect(() => {
    const el = map.getContainer();
    const onWheel = (e: WheelEvent) => {
      if (map.scrollWheelZoom.enabled()) { e.stopPropagation(); return; }
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopPropagation();
      map.setZoomAround(map.mouseEventToContainerPoint(e), map.getZoom() - Math.sign(e.deltaY) * 0.5, { animate: false });
    };
    const on = () => { map.scrollWheelZoom.enable(); el.classList.add('is-zoomable'); };
    const off = () => { map.scrollWheelZoom.disable(); el.classList.remove('is-zoomable'); };
    el.addEventListener('wheel', onWheel, { passive: false });
    map.on('click', on);
    el.addEventListener('mouseleave', off);
    return () => { el.removeEventListener('wheel', onWheel); map.off('click', on); el.removeEventListener('mouseleave', off); };
  }, [map]);

  // Open on the grounds themselves (the ones shown now, e.g. one city's), fitted once the map is
  // actually on screen at its real size.
  const latest = useRef(grounds);
  latest.current = grounds;
  useEffect(() => {
    const el = map.getContainer();
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      map.invalidateSize();
      if (youRef.current) map.fitBounds(nearBounds(youRef.current, latest.current), { padding: [48, 48], maxZoom: 13 });
      else if (latest.current.length) map.fitBounds(groundBounds(latest.current), { padding: [36, 36], maxZoom: 13 });
      io.disconnect();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the set of grounds changes (a city was picked), fit the map to the ones now shown.
  const groundsKey = grounds.map((g) => g.id).join(',');
  const firstKey = useRef(groundsKey);
  useEffect(() => {
    if (groundsKey === firstKey.current) return;
    firstKey.current = groundsKey;
    if (!grounds.length) return;
    const b = groundBounds(grounds);
    const opts = { padding: [36, 36] as [number, number], maxZoom: 13 };
    if (prefersReducedMotion()) map.fitBounds(b, opts); else map.flyToBounds(b, { ...opts, duration: 0.8 });
  }, [groundsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Glide to a ground picked anywhere on the page.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const g = selected && grounds.find((x) => x.id === selected);
    if (!g) return;
    const zoom = Math.max(map.getZoom(), 12);
    // Sit the pin below the middle, so its card has room to open above it.
    const centre = map.unproject(map.project([g.lat, g.lon], zoom).subtract([0, Math.min(150, map.getSize().y * 0.28)]), zoom);
    if (prefersReducedMotion()) map.setView(centre, zoom);
    else map.flyTo(centre, zoom, { duration: 0.8 });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export const GroundMap = memo(function GroundMap({ cityChoice, you = null, grounds, stations, selected, onSelect, hovered = null, onHover, dimmed = null }: {
  cityChoice?: CityChoice;
  /** The player's position when "Near me" is on. */
  you?: { lat: number; lon: number } | null;
  grounds: GroundStatus[];
  stations: StationReading[];
  selected: string | null;
  onSelect: (id: string) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
  /** When filtering, the grounds still shown; the rest fade. */
  dimmed?: Set<string> | null;
}) {
  const [smog, setSmog] = useState(true);
  const [map, setMap] = useState<L.Map | null>(null);
  const bounds = useMemo(() => groundBounds(grounds), [grounds]);
  const byId = useMemo(() => new Map(stations.map((s) => [s.stationId, s])), [stations]);
  const planHere = (id: string) => {
    onSelect(id);
    map?.closePopup();
    document.getElementById('hours')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <div className="map-wrap">
      <div className="section-head">
        <h2>{t('Where the readings come from')}{cityChoice?.city ? <span className="h2-city"> {t('in {city}', { city: t(cityChoice.city) })}</span> : null}</h2>
        <p>{t('Numbered pins are the grounds, small dots the monitoring stations (fainter when their last report is older). The wash of colour is the air between them, weighed the same way as the ground estimates. Click anything for details.')} {coarse ? t('Use two fingers to move and zoom the map.') : t('To zoom with the scroll wheel, click the map first or hold Ctrl/⌘.')}</p>
        {cityChoice && (
          <div className="map-citybar">
            <CityPicker {...cityChoice} />
            <CityBadge city={cityChoice.city} n={grounds.length} onClear={() => cityChoice.onCity(null)} />
          </div>
        )}
      </div>
      <div className="map-frame">
        {cityChoice?.city && <span className="map-city-tag" aria-hidden="true">{t(cityChoice.city)}</span>}
        <MapContainer bounds={bounds} boundsOptions={{ padding: [36, 36] }} scrollWheelZoom={false} dragging={!coarse} zoomSnap={0.25} className="map" ref={setMap} attributionControl>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="map-tiles"
          />
          <Controller grounds={grounds} stations={stations} selected={selected} smog={smog} you={you} />
          {you && (
            <CircleMarker center={[you.lat, you.lon]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1 }} interactive={false}>
              <Tooltip permanent direction="right" offset={[10, 0]} className="you-tip">{t('You')}</Tooltip>
            </CircleMarker>
          )}
          {stations.map((s) => {
            const f = freshness(s.observedAt);
            return (
              <CircleMarker key={s.stationId} center={[s.lat, s.lon]} radius={4.5}
                pathOptions={{ color: '#ffffff', weight: 1.2, fillColor: colourOf(s.pm25), fillOpacity: OPACITY[f], opacity: OPACITY[f] }}>
                <Popup className="map-popup" autoPanPaddingTopLeft={[16, 110]}>
                  <span className="mp-kicker">{t('Monitoring station')}</span>
                  <strong className="mp-title">{s.name}</strong>
                  <span className="mp-value"><i style={{ background: colourOf(s.pm25) }} /> <b>{fmt(s.pm25)}</b> µg/m³ PM2.5</span>
                  <span className="mp-meta">{t('Last report {ago}', { ago: ago(s.observedAt) })}{s.provider ? ` · ${s.provider}` : ''}</span>
                </Popup>
              </CircleMarker>
            );
          })}
          {grounds.map((g) => {
            const hot = selected === g.id || hovered === g.id;
            const faded = !!dimmed && !dimmed.has(g.id);
            const e = g.estimate;
            const near = e.contributions[0];
            const st = near && byId.get(near.stationId);
            return (
              <Marker key={g.id} position={[g.lat, g.lon]} icon={pin(g.rank, colourOf(e.pm25), hot, faded)} zIndexOffset={hot ? 1000 : -g.rank}
                eventHandlers={{ click: () => onSelect(g.id), mouseover: () => { if (!isScrolling()) onHover?.(g.id); }, mouseout: () => onHover?.(null) }}>
                {hot && <Tooltip permanent direction="top" className="map-label">{t(g.name)}</Tooltip>}
                <Popup className="map-popup" autoPanPaddingTopLeft={[16, 110]}>
                  <span className="mp-kicker">{t('Ground #{n}', { n: g.rank })}</span>
                  <strong className="mp-title">{t(g.name)}</strong>
                  <span className="mp-meta">{t(g.campus)}</span>
                  <span className="mp-value"><i style={{ background: colourOf(e.pm25) }} /> <b>{fmt(e.pm25)}</b> µg/m³ <em>{t(bandFor(e.pm25 == null ? null : Math.round(e.pm25)).category)}</em></span>
                  <span className="mp-meta">{t('Likely {low}–{high}', { low: fmt(e.low), high: fmt(e.high) })} · {t(CONF[e.confidenceLabel])}</span>
                  {near && <span className="mp-meta">{t('Nearest: {name}, {km} km', { name: near.name.replace(/, (New )?Delhi.*$/, ''), km: near.distanceKm.toFixed(1) })}{st ? t(', reported {ago}', { ago: ago(st.observedAt) }) : ''}</span>}
                  {NEAREST_METRO[g.id]?.[0] && (
                    <span className="mp-metro"><LineDots stop={NEAREST_METRO[g.id][0]} /> <span><b>{t('Metro:')}</b> {metroText(NEAREST_METRO[g.id][0])}</span></span>
                  )}
                  <span className="mp-actions">
                    <button type="button" className="pill pill-solid mp-btn" onClick={() => planHere(g.id)}>{t('Plan here')}</button>
                    <a className="mp-link" href={mapsLinks(g.name, g.campus, ...fieldOf(g)).directions} target="_blank" rel="noreferrer">{t('Directions')}</a>
                    <a className="mp-link" href={mapsLinks(g.name, g.campus, ...fieldOf(g)).photos} target="_blank" rel="noreferrer">{t('Photos')}</a>
                  </span>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        <div className="map-legend">
          <ul aria-label={t('PM2.5 colours, India National AQI')}>
            {PM25_BANDS.map((b) => <li key={b.category}><i style={{ background: b.color }} />{t(b.category)}</li>)}
          </ul>
          <p><span className="map-legend-dots" aria-hidden="true"><i /><i /><i /></span> {t('fainter dot = older report')}</p>
          <label className="switch switch-light">
            <input type="checkbox" checked={smog} onChange={(ev) => setSmog(ev.target.checked)} />
            <span className="switch-track" aria-hidden="true" />
            <span>{t('Air between stations')}</span>
          </label>
        </div>
        <div className="map-tools">
          <button type="button" className="map-tool" onClick={() => map?.flyToBounds(bounds, { padding: [36, 36], maxZoom: 13, duration: prefersReducedMotion() ? 0 : 0.8 })}>{cityChoice?.city ? t('Fit {city}', { city: t(cityChoice.city) }) : t('Show all')}</button>
        </div>
      </div>
    </div>
  );
});
