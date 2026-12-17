import { useCallback, useEffect, useState } from 'react';
import { loadStatus, type LoadedStatus } from './api';
import { AlertForm } from './components/AlertForm';
import { Explainer } from './components/Explainer';
import { GroundMap } from './components/GroundMap';
import { HazeTimeline } from './components/HazeTimeline';
import { Scorecard } from './components/Scorecard';
import { StationList } from './components/StationList';
import { bandFor } from '../shared/aqi';
import { ago, fmt, timeIST } from './format';

export default function App() {
  const [state, setState] = useState<LoadedStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [, tick] = useState(0);

  const refresh = useCallback(() => {
    loadStatus().then((s) => { setState(s); setError(null); }).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 5 * 60 * 1000);
    const clock = setInterval(() => tick((n) => n + 1), 60 * 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [refresh]);

  if (error && !state) return <main className="shell"><p className="notice notice-error">{error}</p></main>;
  if (!state) return <main className="shell"><p className="loading">Reading the stations…</p></main>;

  const { data, demo } = state;
  const rec = data.recommendation;
  const recGround = data.grounds.find((g) => g.id === rec.groundId);
  const ranked = [...data.grounds].sort((a, b) => a.rank - b.rank);

  return (
    <main className="shell">
      <header className="masthead">
        <span className="brand">Clear Air Window</span>
        <span className="masthead-meta">
          {demo ? `Sample data from ${timeIST(data.generatedAt)}` : `Updated ${data.lastRunAt ? ago(data.lastRunAt) : 'never'}`}
          {' '}from {data.stations.length} stations across Delhi
        </span>
      </header>

      <section className="board" aria-live="polite" aria-labelledby="board-title">
        <div className="board-main">
          <p className="board-lead">Best bet for practice</p>
          <h1 className="board-ground" id="board-title">{recGround ? recGround.name : 'No clear pick yet'}</h1>
          {rec.window && <p className="board-when">{rec.headline.split(', ')[1]?.split(' (')[0]}</p>}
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
          </p>
        )}
        {error && <p className="notice notice-error">Couldn't refresh: {error}</p>}
      </section>

      <HazeTimeline grounds={ranked} window={rec.window} groundId={rec.groundId} selected={selected} onSelect={setSelected} />

      <Scorecard grounds={ranked} selected={selected} onSelect={setSelected} />

      <section className="split">
        <GroundMap grounds={ranked} stations={data.stations} selected={selected} onSelect={setSelected} />
        <StationList stations={data.stations} grounds={ranked} selected={selected} />
      </section>

      <section className="split split-even">
        <AlertForm grounds={ranked} />
        <Explainer />
      </section>

      <footer className="footer">
        Live readings: <a href="https://openaq.org" target="_blank" rel="noreferrer">OpenAQ</a> (CPCB, DPCC, IMD monitors).
        Forecast: <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo</a> (Copernicus CAMS).
        Bands follow India's National AQI for PM2.5. Not medical advice.
      </footer>
    </main>
  );
}

/** A white tin number plate, like the ones hung on a manual scoreboard. */
function Plate({ label, value }: { label: string; value: number | null | undefined }) {
  const band = bandFor(value);
  return (
    <div className="plate" style={{ ['--band' as string]: band.color }}>
      <span className="plate-value">{fmt(value)}</span>
      <span className="plate-label">{label}<br />{band.category.toLowerCase()}</span>
    </div>
  );
}
