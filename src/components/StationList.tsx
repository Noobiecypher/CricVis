import { haversineKm } from '../../shared/geo';
import type { GroundStatus, StationReading } from '../../shared/types';
import { ago, fmt, freshness } from '../format';

/** Every station's last report time, nearest to the selected ground first. */
export function StationList({ stations, grounds, selected }: {
  stations: StationReading[];
  grounds: GroundStatus[];
  selected: string | null;
}) {
  const ground = grounds.find((g) => g.id === selected) ?? null;
  const rows = stations
    .map((s) => ({ s, d: ground ? haversineKm(ground.lat, ground.lon, s.lat, s.lon) : null }))
    .sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : Date.parse(b.s.observedAt) - Date.parse(a.s.observedAt)));
  return (
    <div className="stations">
      <div className="section-head">
        <h2>When each station last reported</h2>
        <p>{ground ? `Nearest to ${ground.name} first.` : 'Most recent first. Pick a ground to sort by distance.'}</p>
      </div>
      <div className="stations-scroll">
        <table className="station-table">
          <thead>
            <tr><th scope="col">Station</th>{ground && <th scope="col">Distance</th>}<th scope="col">PM2.5</th><th scope="col">Last report</th></tr>
          </thead>
          <tbody>
            {rows.map(({ s, d }) => {
              const f = freshness(s.observedAt);
              return (
                <tr key={s.stationId}>
                  <td>{s.name.replace(/, Delhi.*$|, New Delhi.*$/, '')}<span className="provider">{s.provider}</span></td>
                  {ground && <td>{d!.toFixed(1)} km</td>}
                  <td>{fmt(s.pm25)}</td>
                  <td><span className={`age age-${f}`}>{ago(s.observedAt)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
