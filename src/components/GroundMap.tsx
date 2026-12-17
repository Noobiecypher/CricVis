import { memo } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import { bandFor } from '../../shared/aqi';
import type { GroundStatus, StationReading } from '../../shared/types';
import { ago, fmt, freshness } from '../format';
import { isScrolling } from '../site/scrolling';

const OPACITY = { fresh: 0.95, ageing: 0.6, stale: 0.25 } as const;

export const GroundMap = memo(function GroundMap({ grounds, stations, selected, onSelect, hovered = null, onHover, dimmed = null }: {
  grounds: GroundStatus[];
  stations: StationReading[];
  selected: string | null;
  onSelect: (id: string) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
  /** When filtering, the grounds still shown; the rest fade. */
  dimmed?: Set<string> | null;
}) {
  return (
    <div className="map-wrap" id="map">
      <div className="section-head">
        <h2>Where the readings come from</h2>
        <p>Small dots are monitoring stations, faded as their last report gets older. Rings are the grounds.</p>
      </div>
      <MapContainer center={[28.64, 77.16]} zoom={11} scrollWheelZoom={false} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="map-tiles"
        />
        {stations.map((s) => {
          const f = freshness(s.observedAt);
          return (
            <CircleMarker key={s.stationId} center={[s.lat, s.lon]} radius={5}
              pathOptions={{ color: '#26343b', weight: 0.5, fillColor: bandFor(s.pm25).color, fillOpacity: OPACITY[f], opacity: OPACITY[f] }}>
              <Tooltip>{s.name}<br />{fmt(s.pm25)} µg/m³, {ago(s.observedAt)}</Tooltip>
            </CircleMarker>
          );
        })}
        {grounds.map((g) => {
          const hot = selected === g.id || hovered === g.id;
          const faded = dimmed && !dimmed.has(g.id);
          return (
            <CircleMarker key={g.id} center={[g.lat, g.lon]} radius={hot ? 14 : 10}
              eventHandlers={{ click: () => onSelect(g.id), mouseover: () => { if (!isScrolling()) onHover?.(g.id); }, mouseout: () => onHover?.(null) }}
              pathOptions={{ color: hot ? '#0f1c18' : '#26343b', weight: hot ? 3.5 : 2, fillColor: bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25)).color, fillOpacity: faded ? 0.2 : 0.9, opacity: faded ? 0.3 : 1 }}>
              <Tooltip key={hot ? 'pinned' : 'hover'} permanent={hot} direction="top" offset={[0, -10]}>
                <strong>{g.rank}. {g.name}</strong><br />{fmt(g.estimate.pm25)} µg/m³ ({g.estimate.confidenceLabel} confidence)
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
});
