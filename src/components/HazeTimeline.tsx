import { bandFor } from '../../shared/aqi';
import { PRACTICE_HOURS } from '../../shared/grounds';
import type { GroundStatus, PracticeWindow } from '../../shared/types';
import { dayIST, hourIST } from '../format';

const localHour = (iso: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(iso))) % 24;

/** Grounds × next 36 hours, each cell tinted by the corrected forecast. */
export function HazeTimeline({ grounds, window, groundId, onSelect }: {
  grounds: GroundStatus[];
  window: PracticeWindow | null;
  groundId: string | null;
  onSelect: (id: string) => void;
}) {
  const hours = grounds.find((g) => g.forecast.length)?.forecast.map((p) => p.time) ?? [];
  if (!hours.length) return null;
  const inWindow = (gid: string, t: string) =>
    window && gid === groundId && t >= window.start && t < window.end;

  return (
    <section className="haze" aria-labelledby="haze-title">
      <div className="section-head">
        <h2 id="haze-title">The next 36 hours</h2>
        <p>Each square is one hour of expected PM2.5. Practice hours ({PRACTICE_HOURS.start} am to {PRACTICE_HOURS.end - 12} pm) are full height; the outlined block is the pick.</p>
      </div>
      <div className="haze-scroll">
        <table className="haze-grid">
          <thead>
            <tr>
              <th scope="col" className="haze-ground-col"><span className="sr-only">Ground</span></th>
              {hours.map((t, i) => {
                const h = localHour(t);
                return (
                  <th key={t} scope="col" className={h === 0 || i === 0 ? 'haze-hour haze-day' : 'haze-hour'}>
                    {h === 0 || i === 0 ? <span className="haze-daylabel">{dayIST(t)}</span> : null}
                    {h % 3 === 0 ? hourIST(t) : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grounds.map((g) => (
              <tr key={g.id}>
                <th scope="row" className="haze-ground-col">
                  <button type="button" className="link-button" onClick={() => onSelect(g.id)}>{g.name}</button>
                </th>
                {g.forecast.map((p) => {
                  const h = localHour(p.time);
                  const practice = h >= PRACTICE_HOURS.start && h < PRACTICE_HOURS.end;
                  const band = bandFor(p.pm25);
                  return (
                    <td
                      key={p.time}
                      className={`haze-cell${practice ? '' : ' haze-off'}${inWindow(g.id, p.time) ? ' haze-pick' : ''}`}
                      style={{ ['--cell' as string]: band.color }}
                      title={`${g.name}, ${hourIST(p.time)}: about ${Math.round(p.pm25)} µg/m³ (${band.category})`}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
