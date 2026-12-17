/**
 * One shared, passive scroll listener for the whole page.
 * - isScrolling(): true while the page is moving, so hover handlers can ignore the stream of
 *   mouseenter events a still pointer fires as content slides under it.
 * - onScrollFrame(): at most one callback run per animation frame, for scroll-linked styling
 *   that writes CSS variables or transforms directly (no React state, no layout reads in loops).
 */
type Frame = (y: number) => void;
const subscribers = new Set<Frame>();
let scrolling = false;
let idle = 0;
let queued = false;
let installed = false;

function install() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  addEventListener('scroll', () => {
    scrolling = true;
    clearTimeout(idle);
    idle = window.setTimeout(() => { scrolling = false; }, 140);
    if (queued || !subscribers.size) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const y = scrollY;
      subscribers.forEach((fn) => fn(y));
    });
  }, { passive: true });
}

export const isScrolling = () => scrolling;

export function onScrollFrame(fn: Frame): () => void {
  install();
  subscribers.add(fn);
  fn(scrollY);
  return () => { subscribers.delete(fn); };
}

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

install();
