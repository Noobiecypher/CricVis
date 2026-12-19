import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { prefersReducedMotion } from './scrolling';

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
  new Lenis({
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
