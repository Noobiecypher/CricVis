import { t } from '../i18n';
import { FIELD, LINE_COLOUR, NEAREST_METRO, fieldOf, lastLeg, lineLabel, mapsLinks, type MetroStop } from '../metro';

interface Place { id: string; name: string; campus: string; lat: number; lon: number }

/** Coloured dots for the metro line(s) a station is on. */
export function LineDots({ stop }: { stop: MetroStop }) {
  return (
    <span className="metro-dots" aria-hidden="true">
      {stop.lines.map((l) => <i key={l} style={{ background: LINE_COLOUR[l] }} />)}
    </span>
  );
}

/** "Delhi Gate (Violet), 0.3 km, about 5 min walk". */
export const metroText = (s: MetroStop) => t('{name} ({line} line), {km} km, {leg}', { name: s.name, line: lineLabel(s), km: s.km.toFixed(1), leg: lastLeg(s.km) });

const Z = 17;
const TILE = 256;
const W = 320;
const H = 180;

/** A small aerial view centred on the ground, built from free Esri World Imagery tiles. */
function Aerial({ lat, lon, name }: { lat: number; lon: number; name: string }) {
  const n = 2 ** Z;
  const r = (lat * Math.PI) / 180;
  const px = ((lon + 180) / 360) * n * TILE;
  const py = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * TILE;
  const left = px - W / 2;
  const top = py - H / 2;
  const tiles: { x: number; y: number }[] = [];
  for (let x = Math.floor(left / TILE); x <= Math.floor((left + W) / TILE); x++)
    for (let y = Math.floor(top / TILE); y <= Math.floor((top + H) / TILE); y++) tiles.push({ x, y });
  return (
    <figure className="aerial">
      <div className="aerial-view" role="img" aria-label={t('Aerial photo around {name}', { name: t(name) })}>
        {tiles.map(({ x, y }) => (
          <img key={`${x}-${y}`} alt="" loading="lazy" decoding="async" width={TILE} height={TILE}
            src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Z}/${y}/${x}`}
            style={{ left: x * TILE - left, top: y * TILE - top }} />
        ))}
        <span className="aerial-mark" aria-hidden="true" />
      </div>
      <figcaption>{t('The field from above.')} Imagery © Esri, Maxar, Earthstar Geographics</figcaption>
    </figure>
  );
}

/** Getting there and a look at the ground: nearest metro, directions, photos. */
export function GroundTravel({ g }: { g: Place }) {
  const metro = NEAREST_METRO[g.id] ?? [];
  const [lat, lon] = fieldOf(g);
  const links = mapsLinks(g.name, g.campus, lat, lon);
  return (
    <div className="travel">
      <div className="travel-info">
        <h4>{t('Getting there')}</h4>
        {metro.length ? (
          <ul className="metro-list">
            {metro.map((s, k) => (
              <li key={s.name}>
                <LineDots stop={s} />
                <span><b>{k === 0 ? t('Nearest metro station:') : t('Also close:')}</b> {metroText(s)}</span>
              </li>
            ))}
          </ul>
        ) : <p>{t('No metro station nearby.')}</p>}
        <p className="travel-links">
          <a className="pill pill-solid travel-go" href={links.directions} target="_blank" rel="noreferrer">{t('Directions by metro and bus')}</a>
          <a className="pill pill-ghost" href={links.photos} target="_blank" rel="noreferrer">{t('See photos on Google Maps')}</a>
          <a className="pill pill-ghost" href={links.streetView} target="_blank" rel="noreferrer">Street View</a>
        </p>
        <p className="travel-note">{t('Distances are in a straight line from the field; the walk time allows for streets. Metro data © OpenStreetMap contributors.')}</p>
      </div>
      {FIELD[g.id]
        ? <Aerial lat={lat} lon={lon} name={g.name} />
        : <p className="aerial-none">{t('We couldn’t pin down the exact field on this campus, so there’s no aerial view. Use “See photos on Google Maps” to have a look.')}</p>}
    </div>
  );
}
