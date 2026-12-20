import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { prefersReducedMotion } from './scrolling';

let lenis: Lenis | null = null;

/**
 * Eases mouse-wheel and trackpad scrolling on desktop, so a notched wheel glides instead of
 * stepping. The page still scrolls natively underneath (sticky elements, keyboard, find-in-page
 * all work); touch screens and anyone asking for reduced motion get plain native scrolling.
 */
export function startSmoothScroll() {
  if (typeof window === 'undefined' || prefersReducedMotion() || matchMedia('(pointer: coarse)').matches) return;
  // Safari scrolls smoothly by itself, off the main thread. Driving it from script is what stutters there: it limits
  // animation frames (to 30 a second in Low Power Mode). Only Safari's engine has GestureEvent.
  if ('GestureEvent' in window) return;
  lenis = new Lenis({
    autoRaf: true,
    lerp: 0.12,
    wheelMultiplier: 1,
    gestureOrientation: 'vertical', // sideways swipes stay native (carousel, wide grid)
    allowNestedScroll: true, // the station list keeps its own scrolling
    anchors: true, // lands sections below the sticky nav via their scroll-margin-top
    // A map that has wheel zoom switched on keeps the wheel.
    prevent: (node) => !!node.closest?.('.leaflet-container.is-zoomable'),
  });
}

/** How long a glide lasts: longer for longer trips, so the page never races past. */
export const glideMs = (distance: number) => Math.min(1900, 1000 + Math.abs(distance) * 0.2);
/** Starts and stops gently, with a low top speed in the middle. */
export const glideEase = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;

let stopGlide: (() => void) | null = null;

/**
 * Scrolls slowly down (or up) to an element and stops below the sticky nav (its scroll-margin-top). The browser's own
 * smooth scroll covers thousands of pixels in under a second, which feels like a jump. The wheel, a touch or a key
 * hands the page straight back to the reader.
 */
export function glideTo(el: HTMLElement) {
  stopGlide?.();
  if (prefersReducedMotion()) { el.scrollIntoView({ behavior: 'instant', block: 'start' }); return; }
  // Drop any wheel easing still running, so the two don't pull against each other.
  lenis?.stop();
  lenis?.start();

  const from = scrollY;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  // Measured on every frame: pictures loading on the way can move the element.
  const target = () => Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, scrollY + el.getBoundingClientRect().top - margin));
  const total = glideMs(target() - from);
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  let frame = 0;
  let spent = 0;
  let last = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    events.forEach((e) => removeEventListener(e, stop));
    stopGlide = null;
  };
  const step = (now: number) => {
    // A slow frame pauses the glide for a moment instead of making it leap.
    if (last) spent += Math.min(50, now - last);
    last = now;
    const x = Math.min(1, spent / total);
    scrollTo({ top: from + (target() - from) * glideEase(x), behavior: 'instant' });
    if (x < 1) frame = requestAnimationFrame(step); else stop();
  };
  events.forEach((e) => addEventListener(e, stop, { passive: true }));
  stopGlide = stop;
  frame = requestAnimationFrame(step);
}
