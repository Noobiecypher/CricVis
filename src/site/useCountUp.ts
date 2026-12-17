import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from the previous value to the new one, so live numbers visibly arrive. */
export function useCountUp(target: number | null | undefined, ms = 900): number | null {
  const [value, setValue] = useState<number | null>(target == null ? null : reduced() ? target : 0);
  const from = useRef(0);
  useEffect(() => {
    if (target == null) { setValue(null); return; }
    if (reduced()) { setValue(target); from.current = target; return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      setValue(a + (target - a) * eased);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}
