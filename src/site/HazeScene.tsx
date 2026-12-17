/**
 * A floodlit cricket ground seen through Delhi smog, drawn in SVG.
 * The smog follows a real PM2.5 value: the skyline fades, the sun dulls to orange and the
 * floodlights glow harder as the number climbs. Decorative, so hidden from screen readers.
 */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function HazeScene({ pm25, className = '' }: { pm25: number | null; className?: string }) {
  const h = pm25 == null ? 0.45 : clamp((pm25 - 15) / 220, 0, 0.9);
  const lights = [0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => ({ r, c })));
  return (
    <svg className={`haze-scene ${className}`} viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ ['--h' as string]: h }}>
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb6e4" />
          <stop offset="0.7" stopColor="#d7e6ee" />
        </linearGradient>
        <linearGradient id="hs-smog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a99d86" />
          <stop offset="0.6" stopColor="#c8bea8" />
          <stop offset="1" stopColor="#bcb39d" />
        </linearGradient>
        <linearGradient id="hs-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfc6b1" stopOpacity="0" />
          <stop offset="0.5" stopColor="#cfc6b1" stopOpacity="1" />
          <stop offset="1" stopColor="#cfc6b1" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hs-glow">
          <stop offset="0" stopColor="#fffbe8" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fffbe8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hs-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0f1c18" stopOpacity="0.72" />
          <stop offset="0.55" stopColor="#0f1c18" stopOpacity="0.15" />
          <stop offset="1" stopColor="#0f1c18" stopOpacity="0" />
        </linearGradient>
        <clipPath id="hs-field"><ellipse cx="600" cy="640" rx="820" ry="270" /></clipPath>
        <filter id="hs-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="28" /></filter>
      </defs>

      {/* Sky and sun */}
      <rect width="1200" height="700" fill="url(#hs-sky)" />
      <circle cx="840" cy="150" r="46" fill="#fff6d2" opacity={1 - h * 0.5} />
      <circle cx="840" cy="150" r="46" fill="#e8874a" opacity={h * 0.85} />

      {/* Skyline: far layer disappears first */}
      <g fill="#9bb0bc" opacity={1 - h * 0.95}>
        <path d="M0 350 L0 300 L40 300 L40 270 L75 270 L75 310 L120 310 L120 250 L150 250 L150 230 L165 230 L165 250 L190 250 L190 320 L240 320 L240 285 L300 285 L300 330 L360 330 L360 260 L390 260 L390 300 L450 300 L450 340 L520 340 L520 290 L560 290 L560 255 L590 255 L590 300 L650 300 L650 325 L720 325 L720 270 L760 270 L760 310 L820 310 L820 280 L880 280 L880 330 L940 330 L940 245 L965 245 L965 230 L985 230 L985 300 L1040 300 L1040 320 L1100 320 L1100 275 L1150 275 L1150 315 L1200 315 L1200 350 Z" />
      </g>
      <g fill="#6f8792" opacity={1 - h * 0.7}>
        <path d="M0 370 L0 330 L60 330 L60 345 L130 345 L130 315 L170 315 L170 345 L260 345 L260 325 L330 325 L330 350 L420 350 L420 330 L470 330 L470 355 L600 355 L600 335 L680 335 L680 352 L780 352 L780 328 L850 328 L850 350 L960 350 L960 322 L1010 322 L1010 348 L1120 348 L1120 330 L1200 330 L1200 370 Z" />
      </g>

      {/* Smog over the city */}
      <rect width="1200" height="700" fill="url(#hs-smog)" opacity={h * 0.78} />

      {/* Stands */}
      <path d="M-40 420 Q600 330 1240 420 L1240 470 Q600 385 -40 470 Z" fill="#2c463f" />
      <path d="M-40 432 Q600 344 1240 432" stroke="#3c5a51" strokeWidth="3" fill="none" />
      <path d="M-40 446 Q600 358 1240 446" stroke="#3c5a51" strokeWidth="3" fill="none" />

      {/* Floodlight towers: lights burn brighter in thick smog */}
      {[150, 1050].map((x) => (
        <g key={x}>
          <path d={`M${x - 6} 440 L${x - 3} 170 L${x + 3} 170 L${x + 6} 440 Z`} fill="#33463f" />
          <rect x={x - 46} y="122" width="92" height="56" rx="5" fill="#2a3a35" />
          {lights.map(({ r, c }) => (
            <circle key={`${r}${c}`} cx={x - 33 + c * 22} cy={136 + r * 15} r="6" fill="#fffbe8" />
          ))}
          <circle cx={x} cy="150" r={90 + h * 120} fill="url(#hs-glow)" opacity={0.25 + h * 0.7} />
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

      {/* Ground-level smog, drifting */}
      <rect y="330" width="1200" height="200" fill="url(#hs-band)" opacity={h * 0.85} />
      <g className="haze-drift" opacity={h * 0.75} filter="url(#hs-blur)">
        <ellipse cx="260" cy="470" rx="320" ry="60" fill="#d8cfbb" />
        <ellipse cx="900" cy="430" rx="360" ry="70" fill="#d1c8b3" />
        <ellipse cx="620" cy="560" rx="420" ry="60" fill="#ddd5c2" opacity="0.7" />
      </g>

      {/* Shade on the left so the headline stays readable */}
      <rect width="1200" height="700" fill="url(#hs-shade)" />
    </svg>
  );
}
