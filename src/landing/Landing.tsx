import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { bandFor, PM25_BANDS } from '../../shared/aqi';
import { distanceFactor, freshnessFactor, labelFor, PARAMS } from '../../shared/estimate';
import { PRACTICE_HOURS } from '../../shared/grounds';
import type { GroundStatus, StatusResponse } from '../../shared/types';
import { AlertForm } from '../components/AlertForm';
import { ago, dayIST, fmt, freshness, hourIST } from '../format';
import { HazeScene } from '../site/HazeScene';
import { SiteFooter } from '../site/SiteFooter';
import { ArrowIcon, SiteNav } from '../site/SiteNav';
import { useCountUp } from '../site/useCountUp';
import { useStatus } from '../site/useStatus';

const TZ = 'Asia/Kolkata';
const localHour = (iso: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date(iso))) % 24;
const isPractice = (iso: string) => { const h = localHour(iso); return h >= PRACTICE_HOURS.start && h < PRACTICE_HOURS.end; };
const plannerLink = (id: string) => `/planner/?ground=${encodeURIComponent(id)}`;
const initials = (name: string) => name.replace(/\b(Ground|Stadium|Sports|Club|Campus|Cricket)\b/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');

export function Landing() {
  const { state, error } = useStatus();
  const data = state?.data ?? null;
  const ranked = useMemo(() => (data ? [...data.grounds].sort((a, b) => a.rank - b.rank) : []), [data]);

  return (
    <>
      <SiteNav page="home" />
      <main>
        <Hero data={data} ranked={ranked} demo={state?.demo ?? false} error={error} />
        <Intro />
        <HowItWorks />
        {data && ranked.length > 0 && (
          <>
            <GroundCarousel grounds={ranked} />
            <Scoreline ranked={ranked} data={data} />
          </>
        )}
        <section id="alerts" className="wrap alerts-teaser" aria-labelledby="alerts-title">
          <div className="alerts-card">
            <div className="alerts-copy">
              <span className="tag tag-dark">Alerts</span>
              <h2 id="alerts-title">We'll tell you when the air clears.</h2>
              <p>Pick your grounds and how clean the air has to be. We check every 15 minutes and email you once, during practice hours, when a ground gets there.</p>
              <a className="pill pill-light" href="/planner/">See every ground first <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span></a>
            </div>
            <div className="alerts-form-wrap">
              {ranked.length ? <AlertForm grounds={ranked} /> : <p className="muted-on-dark">Loading grounds…</p>}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/* Hero: the scene's smog follows the forecast for the recommended ground as you scrub the hours. */
function Hero({ data, ranked, demo, error }: { data: StatusResponse | null; ranked: GroundStatus[]; demo: boolean; error: string | null }) {
  const focus = data && (data.grounds.find((g) => g.id === data.recommendation.groundId) ?? ranked[0]);
  const forecast = focus?.forecast ?? [];
  const [idx, setIdx] = useState(0);
  const i = Math.min(idx, Math.max(0, forecast.length - 1));
  const point = forecast[i];
  const pm = i === 0 && focus ? focus.estimate.pm25 : point?.pm25 ?? null;
  const shown = useCountUp(pm == null ? null : Math.round(pm));
  const band = bandFor(pm == null ? null : Math.round(pm));
  const win = focus?.bestWindow ?? data?.recommendation.window ?? null;
  const winIdx = win ? forecast.findIndex((p) => p.time === win.start) : -1;
  const cleanest = ranked[0];

  return (
    <header className="hero wrap">
      <div className="hero-frame">
        <HazeScene pm25={pm} />
        <div className="hero-copy">
          <h1>Find the clean-air window for practice.</h1>
          <p>
            Live PM2.5 at {ranked.length || 'Delhi’s'} college and club grounds, corrected against the nearest monitors, and the
            cleanest two hours to train in the next day and a half.
          </p>
          <div className="hero-ctas">
            <a className="pill pill-light" href={focus ? plannerLink(focus.id) : '/planner/'}>
              Plan today's session <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span>
            </a>
            <a className="pill pill-outline-light" href="#how">How we compare grounds</a>
          </div>
        </div>

        {cleanest && (
          <p className="hero-chip" aria-live="polite">
            <span className="live-dot" aria-hidden="true" />
            <span>
              <strong>Delhi now:</strong> {cleanest.name} cleanest, {fmt(cleanest.estimate.pm25)} µg/m³
              {data?.lastRunAt ? `, updated ${ago(data.lastRunAt)}` : ''}{demo ? ' (sample data)' : ''}
            </span>
          </p>
        )}
        {error && !data && <p className="hero-chip">Live data is unavailable right now: {error}</p>}

        {focus && forecast.length > 1 && (
          <div className="hero-scrub">
            <div className="hero-scrub-read">
              <span className="hero-scrub-when">{i === 0 ? 'Right now' : `${dayIST(point.time)}, ${hourIST(point.time)}`} at {focus.name}</span>
              <span className="hero-scrub-value">
                <b>{shown == null ? '–' : Math.round(shown)}</b> µg/m³
                <span className="hero-band" style={{ ['--band' as string]: band.color }}>{band.category}</span>
              </span>
            </div>
            <label className="hero-range">
              <span className="sr-only">Hour to preview, from now to {forecast.length - 1} hours ahead</span>
              <input
                type="range" min={0} max={forecast.length - 1} value={i}
                onChange={(e) => setIdx(Number(e.target.value))}
                style={{ ['--pct' as string]: `${(i / (forecast.length - 1)) * 100}%` }}
                aria-valuetext={`${i === 0 ? 'now' : `${dayIST(point.time)} ${hourIST(point.time)}`}, ${pm == null ? 'no data' : Math.round(pm)} micrograms, ${band.category}`}
              />
            </label>
            <div className="hero-scrub-actions">
              <button type="button" className="pill pill-outline-light" onClick={() => setIdx(0)} disabled={i === 0}>Now</button>
              {winIdx >= 0 && (
                <button type="button" className="pill pill-light" onClick={() => setIdx(winIdx)}>
                  Jump to the best window, {hourIST(win!.start)}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function Intro() {
  return (
    <section className="wrap intro" aria-label="Why this exists">
      <span className="tag">Why this exists</span>
      <p>
        Every winter, Delhi's college teams train through smog that can sit at five times the safe limit. The city has dozens
        of monitors, but none of them stand on your ground, some report every few minutes and some went quiet hours ago.
        We weigh each reading by how near and how fresh it is, and tell you plainly how sure we are.
      </p>
    </section>
  );
}

/* How it works: a sequence, so it is numbered; then a live demo of the weighting rule. */
function HowItWorks() {
  const [km, setKm] = useState(2);
  const [ageH, setAgeH] = useState(0.5);
  const df = distanceFactor(km);
  const ff = freshnessFactor(ageH);
  const w = df * ff;
  const conf = w / (w + PARAMS.EVIDENCE_HALF);
  const label = labelFor(conf, w);
  const rel = PARAMS.MIN_REL_ERROR + PARAMS.MAX_EXTRA_REL_ERROR * (1 - conf);
  const LABEL = { high: 'Solid', medium: 'Patchy', low: 'Thin', none: 'None' } as const;
  const x = 60 + (km / 15) * 420;

  return (
    <section id="how" className="wrap how" aria-labelledby="how-title">
      <div className="how-head">
        <span className="tag">How it works</span>
        <h2 id="how-title">Near beats far. Fresh beats stale.</h2>
      </div>
      <ol className="how-steps">
        <li><h3>Read every monitor</h3><p>Every 15 minutes we pull the latest PM2.5 from around 47 stations across Delhi and the CAMS forecast for each ground.</p></li>
        <li><h3>Weigh by distance and age</h3><p>A station 2 km away counts half as much as one next door. A reading loses half its weight every 90 minutes.</p></li>
        <li><h3>Rank by the worst plausible case</h3><p>Little evidence means a wide range, and we rank by its top, so old or distant data can never flatter a ground.</p></li>
      </ol>

      <div className="demo">
        <div className="demo-controls">
          <h3>Try it with one station</h3>
          <label className="demo-slider">
            <span>Distance from the ground <b>{km.toFixed(1)} km</b></span>
            <input type="range" min={0} max={15} step={0.5} value={km} onChange={(e) => setKm(Number(e.target.value))} />
          </label>
          <label className="demo-slider">
            <span>Age of its last reading <b>{ageH < 1 ? `${Math.round(ageH * 60)} min` : `${ageH.toFixed(ageH % 1 ? 2 : 0).replace(/0$/, '')} h`}</b></span>
            <input type="range" min={0} max={8} step={0.25} value={ageH} onChange={(e) => setAgeH(Number(e.target.value))} />
          </label>
        </div>
        <div className="demo-visual">
          <svg viewBox="0 0 520 170" role="img" aria-label={`A station ${km} km away reporting ${ageH} hours ago counts ${Math.round(w * 100)} percent of a fresh reading next door.`}>
            <line x1="60" y1="75" x2={x} y2="75" stroke="#2e7d4f" strokeWidth={2 + w * 8} strokeLinecap="round" opacity={0.25 + w * 0.75} />
            <circle cx="60" cy="75" r="28" fill="#3f8f55" />
            <g fill="#f7f1dc"><rect x="53" y="64" width="3" height="22" /><rect x="58.5" y="64" width="3" height="22" /><rect x="64" y="64" width="3" height="22" /></g>
            <circle cx={x} cy="75" r={20} fill="#3d7fc1" opacity={0.15 + ff * 0.85} />
            <circle cx={x} cy="75" r={20} fill="none" stroke="#2a5f96" strokeWidth="2" strokeDasharray={ff < 0.5 ? '4 4' : undefined} />
            <g className="demo-axis">
              <line x1="60" y1="140" x2="480" y2="140" />
              {[0, 5, 10, 15].map((k) => (
                <g key={k}><line x1={60 + (k / 15) * 420} y1="134" x2={60 + (k / 15) * 420} y2="146" /><text x={60 + (k / 15) * 420} y="164" textAnchor="middle">{k} km</text></g>
              ))}
            </g>
            <text x="60" y="34" textAnchor="middle" className="demo-svg-label">Ground</text>
            <text x={Math.max(x, 110)} y="34" textAnchor="middle" className="demo-svg-label">Station</text>
          </svg>
          <dl className="demo-read">
            <div><dt>Distance factor</dt><dd>{df.toFixed(2)}</dd></div>
            <div><dt>Freshness factor</dt><dd>{ff.toFixed(2)}</dd></div>
            <div className="demo-weight"><dt>Weight</dt><dd>{Math.round(w * 100)}%<small> of a fresh reading next door</small></dd></div>
            <div><dt>Confidence</dt><dd className={`conf-${label}`}>{LABEL[label]}</dd></div>
            <div><dt>Plausible range</dt><dd>±{Math.round(rel * 100)}%</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}

/* Grounds carousel: one ground in focus at a time, swipe or use the arrows. */
function GroundCarousel({ grounds }: { grounds: GroundStatus[] }) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const startX = useRef<number | null>(null);
  const go = (n: number) => setI(Math.max(0, Math.min(grounds.length - 1, n)));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  const down = (e: PointerEvent) => { startX.current = e.clientX; };
  const up = (e: PointerEvent) => {
    if (startX.current == null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
  };

  return (
    <section id="grounds" className="showcase" aria-labelledby="grounds-title">
      <div className="showcase-inner">
        <span className="showcase-watermark" aria-hidden="true">clear air</span>
        <div className="showcase-head wrap">
          <div>
            <span className="tag tag-dark">Today across Delhi</span>
            <h2 id="grounds-title">Every ground, ranked by the air on it.</h2>
          </div>
          <div className="showcase-nav">
            <button type="button" className="round-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous ground">‹</button>
            <span className="showcase-count">{i + 1} / {grounds.length}</span>
            <button type="button" className="round-btn" onClick={() => go(i + 1)} disabled={i === grounds.length - 1} aria-label="Next ground">›</button>
          </div>
        </div>
        <div className="carousel" role="region" aria-roledescription="carousel" aria-label="Grounds" tabIndex={0}
          onKeyDown={onKey} onPointerDown={down} onPointerUp={up}>
          <ol className="carousel-track" style={{ ['--i' as string]: i }}>
            {grounds.map((g, k) => {
              const band = bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25));
              const win = g.bestWindow;
              const active = k === i;
              return (
                <li key={g.id} className={`gcard${active ? ' is-active' : ''}`} aria-hidden={!active} aria-label={`${k + 1} of ${grounds.length}`}
                  onClick={() => !active && go(k)}>
                  <div className="gcard-top">
                    <span className="gcard-rank">{g.rank}</span>
                    <span className="gcard-band" style={{ ['--band' as string]: band.color }}>{band.category}</span>
                  </div>
                  <h3>{g.name}</h3>
                  <p className="gcard-campus">{g.campus}</p>
                  <p className="gcard-pm"><b>{fmt(g.estimate.pm25)}</b> µg/m³ now
                    <span>likely {fmt(g.estimate.low)}–{fmt(g.estimate.high)}, {g.estimate.confidenceLabel} confidence</span>
                  </p>
                  <p className="gcard-win">{win ? `Best window: ${dayIST(win.start)}, ${hourIST(win.start)}–${hourIST(win.end)}, about ${Math.round(win.avgPm25)}` : 'No clean window in the next 36 hours'}</p>
                  <div className="gcard-actions">
                    <button type="button" className="pill pill-outline-light" tabIndex={active ? 0 : -1}
                      aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)}>
                      {open === g.id ? 'Hide stations' : 'Which stations?'}
                    </button>
                    <a className="pill pill-light" href={plannerLink(g.id)} tabIndex={active ? 0 : -1}>Plan here <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span></a>
                  </div>
                  {open === g.id && (
                    <ul className="gcard-stations">
                      {g.estimate.contributions.slice(0, 3).map((c) => (
                        <li key={c.stationId}>
                          <span>{c.name.replace(/, (New )?Delhi.*$/, '')}</span>
                          <span>{c.distanceKm.toFixed(1)} km, {fmt(c.pm25)}, {Math.round((c.weight / g.estimate.evidence) * 100)}% of the estimate</span>
                        </li>
                      ))}
                      {!g.estimate.contributions.length && <li>No station close enough; this is the forecast model only.</li>}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="carousel-dots" role="group" aria-label="Choose a ground">
          {grounds.map((g, k) => (
            <button key={g.id} type="button" aria-label={`${g.rank}. ${g.name}`} aria-current={k === i} onClick={() => go(k)} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* Cleanest vs haziest, the way a scoreboard shows a result; plus the city in numbers. */
function Scoreline({ ranked, data }: { ranked: GroundStatus[]; data: StatusResponse }) {
  const withPm = ranked.filter((g) => g.estimate.pm25 != null);
  const best = withPm.reduce((a, b) => (b.estimate.pm25! < a.estimate.pm25! ? b : a), withPm[0]);
  const worst = withPm.reduce((a, b) => (b.estimate.pm25! > a.estimate.pm25! ? b : a), withPm[0]);
  const bestN = useCountUp(best ? Math.round(best.estimate.pm25!) : null, 1100);
  const worstN = useCountUp(worst ? Math.round(worst.estimate.pm25!) : null, 1100);
  const [practiceOnly, setPracticeOnly] = useState(true);
  if (!best || !worst) return null;

  const bands = PM25_BANDS.map((b) => ({ ...b, count: withPm.filter((g) => bandFor(Math.round(g.estimate.pm25!)).category === b.category).length }));
  const fresh = { fresh: 0, ageing: 0, stale: 0 };
  data.stations.forEach((s) => { fresh[freshness(s.observedAt)]++; });
  // City average for each forecast hour, across grounds.
  const hours = ranked[0].forecast.map((p, k) => {
    const vals = ranked.map((g) => g.forecast[k]?.pm25).filter((v): v is number => v != null);
    return { time: p.time, pm: vals.reduce((s, v) => s + v, 0) / vals.length };
  }).filter((h) => !practiceOnly || isPractice(h.time));
  const max = Math.max(...hours.map((h) => h.pm), 1);

  return (
    <section className="wrap results" aria-labelledby="results-title">
      <h2 id="results-title" className="sr-only">Delhi in numbers right now</h2>
      <div className="score">
        <span className="tag">Right now</span>
        <div className="score-line">
          <Badge g={best} />
          <p className="score-nums" aria-label={`Cleanest ${best.name} ${Math.round(best.estimate.pm25!)}, haziest ${worst.name} ${Math.round(worst.estimate.pm25!)} micrograms`}>
            <b>{bestN == null ? '–' : Math.round(bestN)}</b><span>:</span><b>{worstN == null ? '–' : Math.round(worstN)}</b>
          </p>
          <Badge g={worst} />
        </div>
        <p className="score-caption">Cleanest against haziest ground, PM2.5 in µg/m³. A {Math.round(worst.estimate.pm25! - best.estimate.pm25!)}-point gap inside one city is why the ground you pick matters.</p>
      </div>

      <div className="bento">
        <article className="bento-card bento-dark">
          <div className="bento-row">
            <h3>Delhi's next 36 hours</h3>
            <label className="switch">
              <input type="checkbox" checked={practiceOnly} onChange={(e) => setPracticeOnly(e.target.checked)} />
              <span className="switch-track" aria-hidden="true" />
              <span>Practice hours</span>
            </label>
          </div>
          <p className="muted-on-dark">Average across all grounds, hour by hour. The dip in the afternoon is when the sun breaks the smog up.</p>
          <div className="spark" role="img" aria-label={`Lowest hourly average ${Math.round(Math.min(...hours.map((h) => h.pm)))} micrograms`}>
            {hours.map((h) => (
              <span key={h.time} title={`${dayIST(h.time)} ${hourIST(h.time)}: about ${Math.round(h.pm)}`}
                style={{ height: `${12 + (h.pm / max) * 88}%`, background: bandFor(Math.round(h.pm)).color }} />
            ))}
          </div>
        </article>

        <article className="bento-card">
          <p className="bento-big">{withPm.length}<span> grounds</span></p>
          <p className="bento-sub">By air-quality band right now</p>
          <ul className="dot-rows">
            {bands.filter((b) => b.count).map((b) => (
              <li key={b.category}>
                <span className="dot-label">{b.category}</span>
                <span className="dot-dots" aria-hidden="true">{Array.from({ length: b.count }, (_, k) => <i key={k} style={{ background: b.color }} />)}</span>
                <span className="dot-count">{b.count}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="bento-card">
          <p className="bento-big">{data.stations.length}<span> stations</span></p>
          <p className="bento-sub">How recently they reported</p>
          <ul className="dot-rows">
            {([['fresh', 'Under 90 min', '#2e7d4f'], ['ageing', '90 min to 4 h', '#d7a84a'], ['stale', 'Over 4 h', '#b3261e']] as const).map(([k, label, color]) => (
              <li key={k}>
                <span className="dot-label">{label}</span>
                <span className="dot-dots" aria-hidden="true">{Array.from({ length: fresh[k] }, (_, n) => <i key={n} style={{ background: color }} />)}</span>
                <span className="dot-count">{fresh[k]}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}

function Badge({ g }: { g: GroundStatus }) {
  const band = bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25));
  return (
    <a className="badge" href={plannerLink(g.id)} style={{ ['--band' as string]: band.color }}>
      <span className="badge-ring" aria-hidden="true">{initials(g.name)}</span>
      <span className="badge-name">{g.name}</span>
    </a>
  );
}
