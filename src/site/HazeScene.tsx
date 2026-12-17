import { memo } from 'react';

/**
 * A floodlit cricket ground seen through Delhi smog, at a time of day.
 * The smog follows a real PM2.5 value: the skyline fades, the sun dulls to orange and the
 * floodlights glow harder as the number climbs. Decorative, so hidden from screen readers.
 *
 * Built for smooth scrolling: the drawing is two static SVG layers (city behind, ground in front),
 * and everything that moves is an HTML layer that only changes transform or opacity, so the
 * compositor can animate it without repainting. Soft gradients stand in for a blur filter, which
 * would have to be recomputed on every frame of the drift.
 * The parent sets --sp (0 at the top of the page, 1 once the hero has scrolled away): the air clears
 * and the city drifts as you scroll.
 */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Smog thickness 0–0.95 for a PM2.5 value; the parent writes it to the hero as --h.
 * Continuous and rising: clear and crisp up to ~25, light haze around 60–90, heavy from ~150,
 * close to a whiteout by 250.
 */
export const hazeLevel = (pm25: number | null) => (pm25 == null ? 0.3 : Math.min(0.95, Math.max(0, (pm25 - 25) / 225) ** 0.85));

/**
 * Everything that depends on the reading is a CSS calc on --h, so the parent can move the smog every
 * frame by setting one custom property, with no React render and no SVG rebuilt.
 */
/**
 * Where the sun and moon are, and how light it is, for a time of day in IST (decimal hours, e.g. 14.5).
 * December in Delhi: sunrise about 7:10, sunset about 17:30. The parent writes these onto the hero as CSS
 * variables, so moving through the day is a handful of style writes and no React render.
 */
export function skyAt(t: number) {
  const h = ((t % 24) + 24) % 24;
  const ramp = (v: number) => Math.min(1, Math.max(0, v));
  const day = ramp((h - 6.4) / 1.2) * ramp((18.2 - h) / 1.2);
  const bump = (c: number, w: number) => Math.max(0, 1 - Math.abs(h - c) / w);
  const dusk = Math.max(bump(7.1, 0.9), bump(17.5, 1));
  const s = (h - 7.1) / 10.4; // 0 at sunrise, 1 at sunset
  const m = (((h - 18) % 24) + 24) % 24 / 12.5; // the moon's night, 6 pm to 6:30 am
  const arc = (k: number) => ({ x: 26 + k * 70, y: 54 - Math.sin(Math.PI * k) * 42 }); // % of the scene: rises behind the headline, sets past the floodlights
  const sun = arc(s), moon = arc(m);
  const seen = (k: number) => ramp(1 - Math.max(0, -k, k - 1) / 0.06);
  return {
    '--day': day, '--dusk': dusk,
    '--sun-x': sun.x, '--sun-y': sun.y, '--sun-o': seen(s), '--sun-low': ramp(1 - Math.sin(Math.PI * ramp(s)) * 2.2),
    '--moon-x': moon.x, '--moon-y': moon.y, '--moon-o': seen(m),
  } as const;
}

export const HazeScene = memo(function HazeScene() {
  const lights = [0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => ({ r, c })));
  return (
    <div className="haze-scene" aria-hidden="true">
      {/* Sky, sun and moon: HTML layers driven by --day, --dusk and the sun/moon positions (see skyAt). */}
      <div className="hs-layer hs-skybox">
        <div className="hs-sky hs-sky-day" />
        <div className="hs-sky hs-sky-dusk" />
        <div className="hs-sky hs-sky-night"><div className="hs-stars" /></div>
        <div className="hs-path hs-sunpath"><div className="hs-sun"><i /></div></div>
        <div className="hs-path hs-moonpath"><div className="hs-moon" /></div>
      </div>

      <svg className="hs-layer hs-back" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        {/* Skyline: far layer disappears first */}
        <g fill="#9bb0bc" style={{ opacity: 'calc(1 - var(--h) * 0.95)' }}>
          <path d="M0 350 L0 300 L40 300 L40 270 L75 270 L75 310 L120 310 L120 250 L150 250 L150 230 L165 230 L165 250 L190 250 L190 320 L240 320 L240 285 L300 285 L300 330 L360 330 L360 260 L390 260 L390 300 L450 300 L450 340 L520 340 L520 290 L560 290 L560 255 L590 255 L590 300 L650 300 L650 325 L720 325 L720 270 L760 270 L760 310 L820 310 L820 280 L880 280 L880 330 L940 330 L940 245 L965 245 L965 230 L985 230 L985 300 L1040 300 L1040 320 L1100 320 L1100 275 L1150 275 L1150 315 L1200 315 L1200 350 Z" />
        </g>
        <g fill="#6f8792" style={{ opacity: 'calc(1 - var(--h) * 0.7)' }}>
          <path d="M0 370 L0 330 L60 330 L60 345 L130 345 L130 315 L170 315 L170 345 L260 345 L260 325 L330 325 L330 350 L420 350 L420 330 L470 330 L470 355 L600 355 L600 335 L680 335 L680 352 L780 352 L780 328 L850 328 L850 350 L960 350 L960 322 L1010 322 L1010 348 L1120 348 L1120 330 L1200 330 L1200 370 Z" />
        </g>
      </svg>

      {/* Night darkens the city; the floodlit ground in front stays bright */}
      <div className="hs-layer hs-dim" />

      {/* Smog over the city: thickness from the data, cleared by scrolling */}
      <div className="hs-layer hs-clear"><div className="hs-smog" /><div className="hs-smog hs-smog-night" /></div>

      <svg className="hs-layer hs-front" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="hs-glow">
            <stop offset="0" stopColor="#fffbe8" stopOpacity="0.95" />
            <stop offset="1" stopColor="#fffbe8" stopOpacity="0" />
          </radialGradient>
          <clipPath id="hs-field"><ellipse cx="600" cy="640" rx="820" ry="270" /></clipPath>
        </defs>
        {/* Stands */}
        <path d="M-40 420 Q600 330 1240 420 L1240 470 Q600 385 -40 470 Z" fill="#2c463f" />
        <path d="M-40 432 Q600 344 1240 432" stroke="#3c5a51" strokeWidth="3" fill="none" />
        <path d="M-40 446 Q600 358 1240 446" stroke="#3c5a51" strokeWidth="3" fill="none" />
        {/* Floodlight towers: lights burn brighter in thick smog */}
        {[920, 1110].map((x) => (
          <g key={x}>
            <path d={`M${x - 6} 440 L${x - 3} 170 L${x + 3} 170 L${x + 6} 440 Z`} fill="#33463f" />
            <rect x={x - 46} y="122" width="92" height="56" rx="5" fill="#2a3a35" />
            {lights.map(({ r, c }) => (
              <circle key={`${r}${c}`} cx={x - 33 + c * 22} cy={136 + r * 15} r="6" fill="#fffbe8" />
            ))}
            <circle className="hs-glow" cx={x} cy="150" r="90" fill="url(#hs-glow)" />
          </g>
        ))}
        {/* Outfield with mowing stripes, rope and pitch */}
        <ellipse cx="600" cy="640" rx="820" ry="270" fill="#3f8f55" />
        <g clipPath="url(#hs-field)" fill="#4ba463" opacity="0.6">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d={`M${-200 + i * 140} 700 L${-130 + i * 140} 700 L${520 + i * 14} 370 L${500 + i * 14} 370 Z`} opacity={i % 2 ? 1 : 0} />
          ))}
        </g>
        <ellipse cx="600" cy="650" rx="770" ry="236" fill="none" stroke="#eef0e2" strokeWidth="3" strokeDasharray="2 10" opacity="0.8" />
        <path d="M572 440 L628 440 L700 700 L500 700 Z" fill="#d6be8a" />
        <path d="M566 462 L634 462 M548 640 L652 640" stroke="#f7f4ea" strokeWidth="3" />
        <g fill="#f7f1dc">
          <rect x="592" y="447" width="3" height="16" /><rect x="598.5" y="447" width="3" height="16" /><rect x="605" y="447" width="3" height="16" />
          <rect x="584" y="612" width="5" height="30" /><rect x="597.5" y="612" width="5" height="30" /><rect x="611" y="612" width="5" height="30" />
        </g>
      </svg>

      {/* Ground-level smog, drifting */}
      <div className="hs-layer hs-clear hs-clear-low">
        <div className="hs-band" />
        <div className="hs-drift"><i /><i /><i /></div>
      </div>

      {/* Shade on the left so the headline stays readable */}
      <div className="hs-layer hs-shade" />
    </div>
  );
});
