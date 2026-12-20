import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { AccuracyPanel } from '../components/AccuracyPanel';
import { bandFor, PM25_BANDS, aqiFromPm25 } from '../../shared/aqi';
import { distanceFactor, freshnessFactor, labelFor, PARAMS } from '../../shared/estimate';
import { PRACTICE_HOURS } from '../../shared/grounds';
import type { GroundStatus, StatusResponse } from '../../shared/types';
import { AlertForm } from '../components/AlertForm';
import { AlertLink } from '../components/AlertLink';
import { ago, dayIST, fmt, freshness, hourIST, hoursText, localHourIST as localHour, longDayIST, shortDayIST, spokenIST } from '../format';
import { NEAREST_METRO, fieldOf, mapsLinks, shortLeg } from '../metro';
import { k as key, t as tr } from '../i18n';
import { LineDots } from '../components/GroundTravel';
import { HazeScene, hazeLevel, skyAt } from '../site/HazeScene';
import { SiteFooter } from '../site/SiteFooter';
import { onScrollFrame, prefersReducedMotion } from '../site/scrolling';
import { ArrowIcon, ProgressRail, SiteNav } from '../site/SiteNav';
import { useCountUp } from '../site/useCountUp';
import { useInView } from '../site/useInView';
import { useStatus } from '../site/useStatus';
import { usePlayer } from '../site/auth';
import { pinFavourites, useFavourites } from '../site/account';
import { StarButton } from '../components/StarButton';
import { GroundWeather } from '../components/GroundWeather';
import { PLANNER } from '../paths';
import { kmText, useNearMe, type NearStatus } from '../nearMe';
import { haversineKm } from '../../shared/geo';

const isPractice = (iso: string) => { const h = localHour(iso); return h >= PRACTICE_HOURS.start && h < PRACTICE_HOURS.end; };
const CONFIDENCE = { high: key('high confidence'), medium: key('medium confidence'), low: key('low confidence'), none: key('none confidence') } as const;
const plannerLink = (id: string) => `${PLANNER}?ground=${encodeURIComponent(id)}`;
const initials = (name: string) => name.replace(/\b(Ground|Stadium|Sports|Club|Campus|Cricket)\b/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');

export function Landing() {
  const { state, error } = useStatus();
  const data = state?.data ?? null;
  const ranked = useMemo(() => (data ? [...data.grounds].sort((a, b) => a.rank - b.rank) : []), [data]);
  // Signed in (or Near me on): the carousel opens on the grounds closest to the player.
  const { player } = usePlayer();
  const near = useNearMe();
  const distances = useMemo(() => {
    const here = near.here;
    if (!here) return null;
    return new Map(ranked.map((g) => { const [lat, lon] = fieldOf(g); return [g.id, haversineKm(here.lat, here.lon, lat, lon)]; }));
  }, [near.here, ranked]);
  const favs = useFavourites();
  // Starred grounds first, then nearest (or best air) first.
  const byDistance = useMemo(() => pinFavourites(distances ? [...ranked].sort((a, b) => distances.get(a.id)! - distances.get(b.id)!) : ranked, favs), [ranked, distances, favs]);

  return (
    <>
      <SiteNav page="home" />
      <ProgressRail />
      <AlertLink />
      <main>
        <Hero data={data} ranked={ranked} demo={state?.demo ?? false} error={error} />
        <Intro />
        <HowItWorks />
        {data && ranked.length > 0 && (
          <>
            <GroundCarousel key={`${distances ? 'near' : 'rank'}-${favs.length}`} grounds={byDistance} distances={distances}
              signedIn={!!player} nearStatus={near.status} onNear={near.ask} onNearOff={near.off} />
            <Scoreline ranked={ranked} data={data} />
          </>
        )}
        <section id="alerts" className="wrap alerts-teaser" aria-labelledby="alerts-title">
          <div className="alerts-card">
            <div className="alerts-copy">
              <span className="tag tag-dark">{tr('Alerts')}</span>
              <h2 id="alerts-title">{tr("We'll tell you when the air clears.")}</h2>
              <p>{tr('Pick your grounds and how clean the air has to be. We check every 15 minutes and email you once, during practice hours, when a ground gets there.')}</p>
              <a className="pill pill-light" href={PLANNER}>{tr('See every ground first')} <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span></a>
            </div>
            <div className="alerts-form-wrap">
              {ranked.length ? <AlertForm grounds={ranked} /> : <p className="muted-on-dark">{tr('Loading grounds…')}</p>}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/* Hero: the scene's smog follows the forecast for the recommended ground as you scrub the hours.
   The slider moves continuously (PM2.5 is interpolated between forecast hours) and settles on the
   nearest hour when you let go. While dragging, the number, the smog and the track fill are written
   straight to the DOM once per frame; React only re-renders when the hour label or band changes,
   and every text box has a fixed width, so nothing under your finger shifts. */
const SCRUB_STEPS = 100; // slider positions per forecast hour

function Hero({ data, ranked, demo, error }: { data: StatusResponse | null; ranked: GroundStatus[]; demo: boolean; error: string | null }) {
  const focus = data && (data.grounds.find((g) => g.id === data.recommendation.groundId) ?? ranked[0]);
  const forecast = useMemo(() => focus?.forecast ?? [], [focus]);
  // Hour 0 is "now": the corrected live estimate rather than the model's hour.
  const values = useMemo(
    () => forecast.map((p, k) => (k === 0 && focus?.estimate.pm25 != null ? focus.estimate.pm25 : p.pm25)),
    [forecast, focus],
  );
  const last = Math.max(0, values.length - 1);
  const [hour, setHour] = useState(0);
  const pos = useRef(0);
  const glide = useRef(0);
  const pending = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const numEl = useRef<HTMLElement>(null);
  const aqiEl = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const pmAt = useCallback((x: number) => {
    if (!values.length) return null;
    const k = Math.max(0, Math.min(last, x));
    const lo = Math.floor(k), hi = Math.min(last, lo + 1);
    return values[lo] + (values[hi] - values[lo]) * (k - lo);
  }, [values, last]);

  // The smog eases toward its target (about a quarter of a second), so it never snaps.
  const fog = useRef({ now: 0.3, target: 0.3, raf: 0 });
  const setFog = useCallback((target: number) => {
    const f = fog.current;
    if (!Number.isFinite(target)) return;
    f.target = target;
    const el = frame.current;
    if (!el) return;
    if (prefersReducedMotion()) { f.now = target; el.style.setProperty('--h', target.toFixed(3)); return; }
    if (f.raf) return;
    let last = performance.now();
    const step = (t: number) => {
      const k = 1 - Math.exp(-(t - last) / 80); // ~250 ms to settle
      last = t;
      f.now += (f.target - f.now) * k;
      if (Math.abs(f.target - f.now) < 0.002) f.now = f.target;
      el.style.setProperty('--h', f.now.toFixed(3));
      f.raf = f.now === f.target ? 0 : requestAnimationFrame(step);
    };
    f.raf = requestAnimationFrame(step);
  }, []);

  // Time of day for a slider position, in IST decimal hours: the sun and moon follow it.
  const istHour = (iso: string) => { const d = new Date(iso); return (d.getUTCHours() + d.getUTCMinutes() / 60 + 5.5) % 24; };
  const hourAt = useCallback((x: number) => {
    if (!forecast.length) return istHour(new Date().toISOString());
    const k = Math.max(0, Math.min(last, x));
    const lo = Math.floor(k);
    // Hour 0 is "now", so start from the real clock rather than the top of the forecast hour.
    const base = lo === 0 ? istHour(new Date().toISOString()) : istHour(forecast[lo].time);
    return base + (k - lo) * (lo === 0 ? Math.max(0, (Date.parse(forecast[Math.min(1, last)].time) - Date.now()) / 3.6e6) : 1);
  }, [forecast, last]);
  const setSky = useCallback((t: number) => {
    const el = frame.current;
    if (!el) return;
    for (const [k, v] of Object.entries(skyAt(t))) el.style.setProperty(k, v.toFixed(3));
  }, []);

  // The one place the scrubber touches the DOM.
  const paint = useCallback((x: number, shown = pmAt(x)) => {
    pos.current = x;
    setFog(hazeLevel(shown));
    setSky(hourAt(x));
    if (numEl.current) numEl.current.textContent = shown == null ? '–' : String(Math.round(shown));
    if (aqiEl.current) aqiEl.current.textContent = shown == null ? '' : `AQI ${aqiFromPm25(shown)}`;
    if (input.current) {
      input.current.style.setProperty('--pct', `${last ? (x / last) * 100 : 0}%`);
      if (Number(input.current.value) !== Math.round(x * SCRUB_STEPS)) input.current.value = String(Math.round(x * SCRUB_STEPS));
    }
    const h = Math.round(x);
    setHour((prev) => (prev === h ? prev : h));
  }, [pmAt, last, setFog, setSky, hourAt]);

  const glideTo = useCallback((target: number, ms = 400) => {
    cancelAnimationFrame(glide.current);
    const to = Math.max(0, Math.min(last, target));
    if (prefersReducedMotion()) { paint(to); return; }
    const from = pos.current, t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      paint(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, [paint, last]);

  // The sky shows the real time of day from the first frame, before any data arrives.
  useEffect(() => { setSky(hourAt(0)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // When data arrives: count the number up and thicken the smog from clear to now.
  const counted = useRef(false);
  useEffect(() => {
    if (!values.length) return;
    // Later refreshes keep the slider where the reader left it.
    if (counted.current || prefersReducedMotion()) { counted.current = true; paint(pos.current); return; }
    counted.current = true;
    const target = values[0], t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      paint(0, target * (1 - (1 - k) ** 3));
      if (k < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(glide.current);
  }, [values, paint]);

  const onInput = (v: number) => {
    cancelAnimationFrame(glide.current);
    cancelAnimationFrame(pending.current);
    pending.current = requestAnimationFrame(() => paint(v / SCRUB_STEPS));
  };
  const settle = () => glideTo(Math.round(pos.current), 220);
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const k = Math.round(pos.current);
    const to = ({ ArrowRight: k + 1, ArrowUp: k + 1, ArrowLeft: k - 1, ArrowDown: k - 1, PageUp: k + 3, PageDown: k - 3, Home: 0, End: last } as Record<string, number>)[e.key];
    if (to == null) return;
    e.preventDefault();
    glideTo(to, 260);
  };

  const point = forecast[Math.min(hour, last)];
  const pm = values[Math.min(hour, last)] ?? null;
  const band = bandFor(pm == null ? null : Math.round(pm));
  const win = focus?.bestWindow ?? data?.recommendation.window ?? null;
  const winIdx = win ? forecast.findIndex((p) => p.time === win.start) : -1;
  const cleanest = ranked[0];
  const when = (t: string) => `${longDayIST(t)} ${spokenIST(t).toLowerCase()}`;

  // Scroll-linked: write --sp straight onto the frame once per frame (no React render), only while it is near the screen.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let height = el.offsetHeight;
    const measure = () => { height = el.offsetHeight; };
    addEventListener('resize', measure);
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-off', !e.isIntersecting));
    io.observe(el);
    const off = prefersReducedMotion() ? () => {} : onScrollFrame((y) => {
      const sp = Math.min(1, Math.max(0, y / (height * 0.8)));
      if (el.style.getPropertyValue('--sp') !== sp.toFixed(3)) el.style.setProperty('--sp', sp.toFixed(3));
    });
    return () => { off(); io.disconnect(); removeEventListener('resize', measure); };
  }, []);

  return (
    <header className="hero wrap" id="top">
      <div className="hero-frame" ref={frame}>
        <HazeScene />
        <div className="hero-copy">
          <h1>{tr('Find the clean-air window for practice.')}</h1>
          <p>
            {ranked.length
              ? tr('Live PM2.5 at {n} cricket grounds across Delhi NCR, corrected against the nearest monitors, and the cleanest two hours to train in the next three days.', { n: ranked.length })
              : tr('Live PM2.5 at the cricket grounds across Delhi NCR, corrected against the nearest monitors, and the cleanest two hours to train in the next three days.')}
          </p>
          <div className="hero-ctas">
            <a className="pill pill-light" href={focus ? plannerLink(focus.id) : PLANNER}>
              {tr("Plan today's session")} <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span>
            </a>
            <a className="pill pill-outline-light" href="#how">{tr('How we compare grounds')}</a>
          </div>
        </div>

        {cleanest && (
          <p className="hero-chip" aria-live="polite">
            <span className="live-dot" aria-hidden="true" />
            <span>
              <strong>{tr('Delhi NCR now:')}</strong> {tr('{name} cleanest, {pm} µg/m³', { name: tr(cleanest.name), pm: fmt(cleanest.estimate.pm25) })}
              {data?.lastRunAt ? tr(', updated {ago}', { ago: ago(data.lastRunAt) }) : ''}{demo ? ` (${tr('sample data')})` : ''}
            </span>
          </p>
        )}
        {error && !data && <p className="hero-chip">{tr('Live data is unavailable right now: {error}', { error })}</p>}

        {!(focus && forecast.length > 1) && !error && (
          /* Same size as the real bar, so nothing jumps when the data lands. */
          <div className="hero-scrub is-loading" aria-hidden="true">
            <div className="hero-scrub-read">
              <span className="hero-scrub-when">{tr('Loading the next 72 hours…')}</span>
              <span className="hero-scrub-value"><b>–</b> µg/m³<span className="hero-band hero-band-empty" /></span>
            </div>
            <div className="hero-range"><input type="range" disabled tabIndex={-1} defaultValue={0} /></div>
            <div className="hero-scrub-actions"><span className="pill pill-outline-light hero-skel">{tr('Now')}</span></div>
          </div>
        )}
        {focus && forecast.length > 1 && (
          <div className="hero-scrub">
            <div className="hero-scrub-read">
              <span className="hero-scrub-when">{hour === 0 ? tr('Right now at {name}', { name: tr(focus.name) }) : tr('{when} at {name}', { when: `${dayIST(point.time)}, ${hourIST(point.time)}`, name: tr(focus.name) })}</span>
              <span className="hero-scrub-value">
                <b ref={numEl}>–</b> µg/m³
                <span ref={aqiEl} className="hero-aqi" />
                <span className="hero-band" style={{ ['--band' as string]: band.color }}>{tr(band.category)}</span>
              </span>
            </div>
            <label className="hero-range">
              <span className="sr-only">{tr('Hour to preview, from now to {n} hours ahead', { n: last })}</span>
              <input
                ref={input} type="range" min={0} max={last * SCRUB_STEPS} step={1} defaultValue={0}
                onInput={(e) => onInput(Number(e.currentTarget.value))}
                onPointerUp={settle} onTouchEnd={settle} onKeyDown={onKey}
                aria-valuetext={`${hour === 0 ? tr('Now') : when(point.time)}, ${pm == null ? tr('No data') : `${tr('{n} micrograms', { n: Math.round(pm) })}, ${tr(band.category)}`}`}
              />
            </label>
            <div className="hero-scrub-actions">
              <button type="button" className="pill pill-outline-light" onClick={() => glideTo(0)} disabled={hour === 0}>{tr('Now')}</button>
              {winIdx >= 0 && (
                <button type="button" className="pill pill-light" onClick={() => glideTo(winIdx)}>
                  {tr('Jump to the best window, {when}', { when: `${dayIST(win!.start) === dayIST(new Date().toISOString()) ? '' : `${shortDayIST(win!.start)} `}${hourIST(win!.start)}` })}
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
    <section className="wrap intro" aria-label={tr('Why this exists')}>
      <span className="tag">{tr('Why this exists')}</span>
      <p>
        {tr("Every winter, Delhi's college teams train through smog that can sit at five times the safe limit. The city has dozens of monitors, but none of them stand on your ground, some report every few minutes and some went quiet hours ago. We weigh each reading by how near and how fresh it is, and tell you plainly how sure we are.")}
      </p>
    </section>
  );
}

/* How it works: a scroll story. On wide screens the demo stays put while the three steps scroll past,
   and each step sets the demo to a station that illustrates it. The sliders stay draggable throughout. */
const STEPS = [
  { title: key('Read every monitor'), text: key('Every 15 minutes we pull the latest PM2.5 from around 47 stations across Delhi and the CAMS forecast for each ground.'), km: 0.5, ageH: 0.25, demo: key('A station next door with a fresh reading: almost full weight.') },
  { title: key('Weigh by distance and age'), text: key('A station 2 km away counts half as much as one next door. A reading loses half its weight every 90 minutes.'), km: 4, ageH: 2, demo: key('4 km away and 2 hours old: the weight drops fast.') },
  { title: key('Rank by the worst plausible case'), text: key('Little evidence means a wide range, and we rank by its top, so old or distant data can never flatter a ground.'), km: 6, ageH: 3, demo: key('Far and stale: confidence is thin and the range is wide.') },
];

function HowItWorks() {
  const [km, setKm] = useState(STEPS[0].km);
  const [ageH, setAgeH] = useState(STEPS[0].ageH);
  const [step, setStep] = useState(0);
  const tween = useRef(0);
  const now = useRef({ km: STEPS[0].km, ageH: STEPS[0].ageH });
  now.current = { km, ageH };
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  // Glide the sliders to a step's example values.
  const apply = useCallback((k: number) => {
    setStep(k);
    cancelAnimationFrame(tween.current);
    const to = STEPS[k];
    if (prefersReducedMotion()) { setKm(to.km); setAgeH(to.ageH); return; }
    const from = { ...now.current };
    const t0 = performance.now();
    const run = (t: number) => {
      const p = Math.min(1, (t - t0) / 650);
      const e = 1 - (1 - p) ** 3;
      setKm(Math.round((from.km + (to.km - from.km) * e) * 10) / 10);
      setAgeH(Math.round((from.ageH + (to.ageH - from.ageH) * e) * 100) / 100);
      if (p < 1) tween.current = requestAnimationFrame(run);
    };
    tween.current = requestAnimationFrame(run);
  }, []);

  // On wide screens the step crossing the middle of the screen drives the demo.
  useEffect(() => {
    const wide = matchMedia('(min-width: 961px)');
    let io: IntersectionObserver | null = null;
    const attach = () => {
      io?.disconnect();
      if (!wide.matches) return;
      io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) apply(Number((e.target as HTMLElement).dataset.step)); });
      }, { rootMargin: '-45% 0px -50% 0px' });
      stepRefs.current.forEach((el) => el && io!.observe(el));
    };
    attach();
    wide.addEventListener('change', attach);
    return () => { io?.disconnect(); wide.removeEventListener('change', attach); cancelAnimationFrame(tween.current); };
  }, [apply]);

  const drag = (set: (v: number) => void) => (v: number) => { cancelAnimationFrame(tween.current); set(v); };
  const df = distanceFactor(km);
  const ff = freshnessFactor(ageH);
  const w = df * ff;
  const conf = w / (w + PARAMS.EVIDENCE_HALF);
  const label = labelFor(conf, w);
  const rel = PARAMS.MIN_REL_ERROR + PARAMS.MAX_EXTRA_REL_ERROR * (1 - conf);
  const LABEL = { high: tr('Solid'), medium: tr('Patchy'), low: tr('Thin'), none: tr('None') } as const;
  const x = 60 + (km / 15) * 420;

  return (
    <section id="how" className="wrap how" aria-labelledby="how-title">
      <div className="how-head">
        <span className="tag">{tr('How it works')}</span>
        <h2 id="how-title">{tr('Near beats far. Fresh beats stale.')}</h2>
      </div>
      <div className="story">
        <ol className="how-steps">
          {STEPS.map((s, k) => (
            <li key={s.title} data-step={k} ref={(el) => { stepRefs.current[k] = el; }} className={step === k ? 'is-active' : ''}>
              <h3>{tr(s.title)}</h3>
              <p>{tr(s.text)}</p>
              <button type="button" className="step-try" aria-pressed={step === k} onClick={() => {
                apply(k);
                // On narrow screens the demo sits below the steps: bring it into view to watch the change.
                if (!matchMedia('(min-width: 961px)').matches) {
                  document.querySelector('.story-stage')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
                }
              }}>
                {step === k ? tr('Shown in the demo') : tr('Show me in the demo')}
              </button>
            </li>
          ))}
        </ol>

        <div className="story-stage">
          <div className="demo">
            <div className="demo-controls">
              <h3>{tr('Try it with one station')}</h3>
              <p className="demo-note" aria-live="polite">{tr(STEPS[step].demo)}</p>
              <label className="demo-slider">
                <span>{tr('Distance from the ground')} <b>{tr('{n} km', { n: km.toFixed(1) })}</b></span>
                <input type="range" min={0} max={15} step={0.1} value={km} onChange={(e) => drag(setKm)(Number(e.target.value))}
                  style={{ ['--pct' as string]: `${(km / 15) * 100}%` }} />
              </label>
              <label className="demo-slider">
                <span>{tr('Age of its last reading')} <b>{ageH < 1 ? tr('{n} min', { n: Math.round(ageH * 60) }) : hoursText((Math.round(ageH * 4) / 4).toFixed(2).replace(/\.?0+$/, ''))}</b></span>
                <input type="range" min={0} max={8} step={0.05} value={ageH} onChange={(e) => drag(setAgeH)(Number(e.target.value))}
                  style={{ ['--pct' as string]: `${(ageH / 8) * 100}%` }} />
              </label>
            </div>
            <div className="demo-visual">
              <svg viewBox="0 0 520 170" role="img" aria-label={tr('A station {km} km away reporting {h} hours ago counts {w} percent of a fresh reading next door.', { km, h: ageH, w: Math.round(w * 100) })}>
                <line x1="60" y1="75" x2={x} y2="75" stroke="#2e7d4f" strokeWidth={2 + w * 8} strokeLinecap="round" opacity={0.25 + w * 0.75} />
                <circle cx="60" cy="75" r="28" fill="#3f8f55" />
                <g fill="#f7f1dc"><rect x="53" y="64" width="3" height="22" /><rect x="58.5" y="64" width="3" height="22" /><rect x="64" y="64" width="3" height="22" /></g>
                <circle cx={x} cy="75" r={20} fill="#3d7fc1" opacity={0.15 + ff * 0.85} />
                <circle cx={x} cy="75" r={20} fill="none" stroke="#2a5f96" strokeWidth="2" strokeDasharray={ff < 0.5 ? '4 4' : undefined} />
                <g className="demo-axis">
                  <line x1="60" y1="140" x2="480" y2="140" />
                  {[0, 5, 10, 15].map((k) => (
                    <g key={k}><line x1={60 + (k / 15) * 420} y1="134" x2={60 + (k / 15) * 420} y2="146" /><text x={60 + (k / 15) * 420} y="164" textAnchor="middle">{tr('{n} km', { n: k })}</text></g>
                  ))}
                </g>
                <text x="60" y="34" textAnchor="middle" className="demo-svg-label">{tr('Ground')}</text>
                {/* The label rides with the station; close to the ground it drops below so the two never collide. */}
                <text x={x} y={x < 140 ? 124 : 34} textAnchor="middle" className="demo-svg-label">{tr('Station')}</text>
              </svg>
              <dl className="demo-read">
                <div><dt>{tr('Distance factor')}</dt><dd>{df.toFixed(2)}</dd></div>
                <div><dt>{tr('Freshness factor')}</dt><dd>{ff.toFixed(2)}</dd></div>
                <div className="demo-weight"><dt>{tr('Weight')}</dt><dd>{Math.round(w * 100)}%<small> {tr('of a fresh reading next door')}</small></dd></div>
                <div><dt>{tr('Confidence')}</dt><dd className={`conf-${label}`}>{LABEL[label]}</dd></div>
                <div><dt>{tr('Plausible range')}</dt><dd>±{Math.round(rel * 100)}%</dd></div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* Grounds carousel: a native horizontal scroller with snap points, so touch swipes get the
   platform's own momentum. With a mouse you can drag it too; a flick carries on by its speed. */
function GroundCarousel({ grounds, distances, signedIn, nearStatus, onNear, onNearOff }: {
  grounds: GroundStatus[];
  distances: Map<string, number> | null;
  signedIn: boolean;
  nearStatus: NearStatus;
  onNear: () => void;
  onNearOff: () => void;
}) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const track = useRef<HTMLOListElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean; samples: { x: number; t: number }[] } | null>(null);
  const frame = useRef(0);

  const step = () => {
    const el = track.current;
    const cards = el?.children;
    if (!el || !cards || cards.length < 2) return 1;
    return (cards[1] as HTMLElement).offsetLeft - (cards[0] as HTMLElement).offsetLeft;
  };
  const go = (n: number) => {
    const k = Math.max(0, Math.min(grounds.length - 1, n));
    track.current?.scrollTo({ left: k * step(), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    setI(k);
  };
  // The card nearest the middle is the active one; read once per frame while scrolling.
  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = track.current;
      if (!el) return;
      const k = Math.max(0, Math.min(grounds.length - 1, Math.round(el.scrollLeft / step())));
      setI((prev) => (prev === k ? prev : k));
    });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };

  // Mouse drag with momentum (touch and trackpads scroll natively).
  const down = (e: PointerEvent<HTMLOListElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('a, button')) return;
    const el = e.currentTarget;
    drag.current = { x: e.clientX, left: el.scrollLeft, moved: false, samples: [{ x: e.clientX, t: performance.now() }] };
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-dragging');
  };
  const move = (e: PointerEvent<HTMLOListElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 4) d.moved = true;
    e.currentTarget.scrollLeft = d.left - dx;
    d.samples.push({ x: e.clientX, t: performance.now() });
    if (d.samples.length > 5) d.samples.shift();
  };
  const up = (e: PointerEvent<HTMLOListElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const el = e.currentTarget;
    el.classList.remove('is-dragging');
    const a = d.samples[0], b = d.samples[d.samples.length - 1];
    const v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; // px per ms
    const projected = el.scrollLeft - v * 250;
    go(Math.round(projected / step()));
    if (d.moved) {
      // Swallow the click that ends a drag so it doesn't select a card.
      el.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true });
    }
  };

  return (
    <section id="grounds" className="showcase" aria-labelledby="grounds-title">
      <div className="showcase-inner">
        <span className="showcase-watermark" aria-hidden="true">{tr('clear air')}</span>
        <div className="showcase-head wrap">
          <div>
            {distances ? (
              <>
                <span className="tag tag-dark">📍 {tr('Closest to you first')}</span>
                <h2 id="grounds-title">{tr('The grounds nearest you, and the air on them.')}</h2>
                <p className="showcase-near">{tr('Your location stays on this device.')} <button type="button" onClick={onNearOff}>{tr('Rank by air instead')}</button></p>
              </>
            ) : (
              <>
                <span className="tag tag-dark">{tr('Today across Delhi NCR')}</span>
                <h2 id="grounds-title">{tr('Every ground, ranked by the air on it.')}</h2>
                {signedIn && (
                  <p className="showcase-near">
                    {nearStatus === 'denied' ? tr('Location is blocked for this site; allow it in your browser to see your closest grounds first.')
                      : `${nearStatus === 'unavailable' ? tr("Couldn't get your location.") : tr('Want the grounds closest to you first?')} `}
                    {nearStatus !== 'denied' && <button type="button" onClick={onNear} disabled={nearStatus === 'asking'}>{nearStatus === 'asking' ? tr('Finding you…') : `📍 ${tr('Use my location')}`}</button>}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="showcase-nav">
            <button type="button" className="round-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label={tr('Previous ground')}>‹</button>
            <span className="showcase-count" aria-live="polite">{i + 1} / {grounds.length}</span>
            <button type="button" className="round-btn" onClick={() => go(i + 1)} disabled={i === grounds.length - 1} aria-label={tr('Next ground')}>›</button>
          </div>
        </div>
        <div className="carousel" role="region" aria-roledescription="carousel" aria-label={tr('Grounds')}>
        <ol ref={track} className="carousel-track" aria-label={tr('Grounds, drag or swipe, or use the arrow keys')} tabIndex={0}
          onScroll={onScroll} onKeyDown={onKey} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {grounds.map((g, k) => {
            const band = bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25));
            const win = g.bestWindow;
            const active = k === i;
            return (
              <li key={g.id} className={`gcard${active ? ' is-active' : ''}`} aria-label={tr('{i} of {n}', { i: k + 1, n: grounds.length })}
                onClick={() => !active && go(k)}>
                <div className="gcard-top">
                  <span className="gcard-rank">{g.rank}</span>
                  <span className="gcard-band" style={{ ['--band' as string]: band.color }}>{tr(band.category)}</span>
                  <StarButton id={g.id} name={g.name} className="gcard-star" />
                </div>
                <h3>{tr(g.name)}</h3>
                <p className="gcard-campus">{tr(g.campus)}{distances?.has(g.id) && <b className="gcard-km"> · 📍 {tr('{km} away', { km: kmText(distances.get(g.id)!) })}</b>}</p>
                <p className="gcard-pm"><b>{fmt(g.estimate.pm25)}</b> {tr('µg/m³ now')}
                  <span>{tr('likely {low}–{high}, {confidence}', { low: fmt(g.estimate.low), high: fmt(g.estimate.high), confidence: tr(CONFIDENCE[g.estimate.confidenceLabel]) })}</span>
                </p>
                <GroundWeather g={g} compact />
                <p className="gcard-win">{win ? tr('Best window: {when}, about {pm}', { when: `${dayIST(win.start)}, ${hourIST(win.start)}–${hourIST(win.end)}`, pm: Math.round(win.avgPm25) }) : tr('No clean window in the next 72 hours')}</p>
                {NEAREST_METRO[g.id]?.[0] && (() => { const m = NEAREST_METRO[g.id][0]; return (
                  <p className="gcard-metro"><LineDots stop={m} /> <span>{tr('Metro:')} <b>{m.name}</b>, {tr('{n} km', { n: m.km.toFixed(1) })}, {shortLeg(m.km)}
                    {' · '}<a href={mapsLinks(g.name, g.campus, ...fieldOf(g)).photos} target="_blank" rel="noreferrer" tabIndex={active ? 0 : -1}>{tr('Photos')}</a></span></p>
                ); })()}
                <div className="gcard-actions">
                  <button type="button" className="pill pill-outline-light" tabIndex={active ? 0 : -1}
                    aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)}>
                    {open === g.id ? tr('Hide stations') : tr('Which stations?')}
                  </button>
                  <a className="pill pill-light" href={plannerLink(g.id)} tabIndex={active ? 0 : -1}>{tr('Plan here')} <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span></a>
                </div>
                {open === g.id && (
                  <ul className="gcard-stations">
                    {g.estimate.contributions.slice(0, 3).map((c) => (
                      <li key={c.stationId}>
                        <span>{c.name.replace(/, (New )?Delhi.*$/, '')}</span>
                        <span>{tr('{km} km, {pm}, {share}% of the estimate', { km: c.distanceKm.toFixed(1), pm: fmt(c.pm25), share: Math.round((c.weight / g.estimate.evidence) * 100) })}</span>
                      </li>
                    ))}
                    {!g.estimate.contributions.length && <li>{tr('No station close enough; this is the forecast model only.')}</li>}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
        </div>
        {grounds.length <= 16 ? (
          <div className="carousel-dots" role="group" aria-label={tr('Choose a ground')}>
            {grounds.map((g, k) => (
              <button key={g.id} type="button" aria-label={`${g.rank}. ${tr(g.name)}`} aria-current={k === i} onClick={() => go(k)} />
            ))}
          </div>
        ) : (
          /* Too many grounds for a row of dots: a thin bar shows how far along the list you are. */
          <div className="carousel-progress" aria-hidden="true"><i style={{ width: `${((i + 1) / grounds.length) * 100}%` }} /></div>
        )}
      </div>
    </section>
  );
}

/* Cleanest vs haziest, the way a scoreboard shows a result; plus the city in numbers. */
function Scoreline({ ranked, data }: { ranked: GroundStatus[]; data: StatusResponse }) {
  const withPm = ranked.filter((g) => g.estimate.pm25 != null);
  const best = withPm.reduce((a, b) => (b.estimate.pm25! < a.estimate.pm25! ? b : a), withPm[0]);
  const worst = withPm.reduce((a, b) => (b.estimate.pm25! > a.estimate.pm25! ? b : a), withPm[0]);
  const [ref, inView] = useInView<HTMLElement>();
  const bestN = useCountUp(best ? (inView ? Math.round(best.estimate.pm25!) : 0) : null, 1100);
  const worstN = useCountUp(worst ? (inView ? Math.round(worst.estimate.pm25!) : 0) : null, 1100);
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
    <section ref={ref} id="results" className={`wrap results${inView ? ' is-in' : ''}`} aria-labelledby="results-title">
      <h2 id="results-title" className="sr-only">{tr('Delhi in numbers right now')}</h2>
      <div className="score">
        <span className="tag">{tr('Right now')}</span>
        <div className="score-line">
          <Badge g={best} />
          <p className="score-nums" aria-label={tr('Cleanest {a} {x}, haziest {b} {y} micrograms', { a: tr(best.name), x: Math.round(best.estimate.pm25!), b: tr(worst.name), y: Math.round(worst.estimate.pm25!) })}>
            <b>{bestN == null ? '–' : Math.round(bestN)}</b><span>:</span><b>{worstN == null ? '–' : Math.round(worstN)}</b>
          </p>
          <Badge g={worst} />
        </div>
        <p className="score-caption">{tr('Cleanest against haziest ground, PM2.5 in µg/m³. A {n}-point gap inside one city is why the ground you pick matters.', { n: Math.round(worst.estimate.pm25! - best.estimate.pm25!) })}</p>
      </div>

      <div className="bento">
        <article className="bento-card bento-dark">
          <div className="bento-row">
            <h3>{tr("Delhi NCR's next 72 hours")}</h3>
            <label className="switch">
              <input type="checkbox" checked={practiceOnly} onChange={(e) => setPracticeOnly(e.target.checked)} />
              <span className="switch-track" aria-hidden="true" />
              <span>{tr('Practice hours')}</span>
            </label>
          </div>
          <p className="muted-on-dark">{tr('Average across all grounds, hour by hour. The dip in the afternoon is when the sun breaks the smog up.')}</p>
          <div className="spark" role="img" aria-label={tr('Lowest hourly average {n} micrograms', { n: Math.round(Math.min(...hours.map((h) => h.pm))) })}>
            {hours.map((h, k) => (
              <span key={h.time} title={tr('{when}: about {n}', { when: `${dayIST(h.time)} ${hourIST(h.time)}`, n: Math.round(h.pm) })}
                style={{ height: `${12 + (h.pm / max) * 88}%`, background: bandFor(Math.round(h.pm)).color, ['--k' as string]: k }} />
            ))}
          </div>
        </article>

        <article className="bento-card">
          <p className="bento-big">{withPm.length}<span> {tr('grounds')}</span></p>
          <p className="bento-sub">{tr('By air-quality band right now')}</p>
          <ul className="dot-rows">
            {bands.filter((b) => b.count).map((b) => (
              <li key={b.category}>
                <span className="dot-label">{tr(b.category)}</span>
                <span className="dot-dots" aria-hidden="true">{Array.from({ length: b.count }, (_, k) => <i key={k} style={{ background: b.color, ['--k' as string]: k }} />)}</span>
                <span className="dot-count">{b.count}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="bento-card">
          <p className="bento-big">{data.stations.length}<span> {tr('stations')}</span></p>
          <p className="bento-sub">{tr('How recently they reported')}</p>
          <ul className="dot-rows">
            {([['fresh', tr('Under 90 min'), '#2e7d4f'], ['ageing', tr('90 min to 4 h'), '#d7a84a'], ['stale', tr('Over 4 h'), '#b3261e']] as const).map(([k, label, color]) => (
              <li key={k}>
                <span className="dot-label">{label}</span>
                <span className="dot-dots" aria-hidden="true">{Array.from({ length: fresh[k] }, (_, n) => <i key={n} style={{ background: color, ['--k' as string]: n }} />)}</span>
                <span className="dot-count">{fresh[k]}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
      <AccuracyPanel accuracy={data.accuracy} variant="dark" />
    </section>
  );
}

function Badge({ g }: { g: GroundStatus }) {
  const band = bandFor(g.estimate.pm25 == null ? null : Math.round(g.estimate.pm25));
  return (
    <a className="badge" href={plannerLink(g.id)} style={{ ['--band' as string]: band.color }}>
      <span className="badge-ring" aria-hidden="true">{initials(g.name)}</span>
      <span className="badge-name">{tr(g.name)}</span>
    </a>
  );
}
