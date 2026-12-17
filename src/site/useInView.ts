import { useEffect, useRef, useState } from 'react';

/** True once the element has scrolled into view (and stays true), so entrances play once. */
export function useInView<T extends Element>(rootMargin = '0px 0px -15% 0px') {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, rootMargin]);
  return [ref, seen] as const;
}

/** The id of the section that holds the middle band of the screen, for "you are here" navigation. */
export function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join();
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => visible.set(e.target.id, e.isIntersecting));
      const first = ids.find((id) => visible.get(id));
      if (first) setActive(first);
    }, { rootMargin: '-35% 0px -60% 0px' });
    // Sections can mount after data arrives, so look again briefly until all are found.
    let tries = 0;
    const seen = new Set<string>();
    const attach = () => {
      ids.forEach((id) => { const el = document.getElementById(id); if (el && !seen.has(id)) { seen.add(id); io.observe(el); } });
      if (seen.size < ids.length && tries++ < 20) timer = window.setTimeout(attach, 500);
    };
    let timer = 0;
    attach();
    return () => { clearTimeout(timer); io.disconnect(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}
