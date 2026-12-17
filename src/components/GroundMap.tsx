import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import { bandFor } from '../../shared/aqi';
import type { GroundStatus, StationReading } from '../../shared/types';
import { ago, fmt, freshness } from '../format';

const OPACITY = { fresh: 0.95, ageing: 0.6, stale: 0.25 } as const;

export function GroundMap({ grounds, stations, selected, onSelect }: {
  grounds: GroundStatus[];
  stations: StationReading[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="map-wrap">
      <div className="section-head">
        <h2>Where the readings come from</h2>
        <p>Small dots are monitoring stations, faded as their last report gets older. Rings are the grounds.</p>
      </div>
      <MapContainer center={[28.64, 77.16]} zoom={11} scrollWheelZoom={false} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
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
        {grounds.map((g) => (
          <CircleMarker key={g.id} center={[g.lat, g.lon]} radius={selected === g.id ? 14 : 10}
            eventHandlers={{ click: () => onSelect(g.id) }}
            pathOptions={{ color: '#26343b', weight: selected === g.id ? 3 : 2, fillColor: bandFor(g.estimate.pm25).color, fillOpacity: 0.85 }}>
            <Tooltip permanent={selected === g.id} direction="top" offset={[0, -10]}>
              <strong>{g.rank}. {g.name}</strong><br />{fmt(g.estimate.pm25)} µg/m³ ({g.estimate.confidenceLabel} confidence)
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
