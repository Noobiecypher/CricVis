import { useEffect, useRef } from 'react';
import { onScrollFrame } from './scrolling';
import { useActiveSection } from './useInView';

type Link = { id: string; label: string };
export const HOME_SECTIONS: Link[] = [
  { id: 'top', label: 'Live now' },
  { id: 'how', label: 'How it works' },
  { id: 'grounds', label: 'Grounds' },
  { id: 'results', label: 'In numbers' },
  { id: 'alerts', label: 'Alerts' },
];
const PLANNER_SECTIONS: Link[] = [
  { id: 'pick', label: 'Pick' },
  { id: 'hours', label: '72 hours' },
  { id: 'grounds', label: 'Grounds' },
  { id: 'map', label: 'Map' },
  { id: 'alerts', label: 'Alerts' },
];

/** Writes page progress (0–1) into an element's transform, once per frame, without re-rendering. */
export function useScrollProgress<T extends HTMLElement>(axis: 'X' | 'Y') {
  const ref = useRef<T>(null);
  useEffect(() => onScrollFrame((y) => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (ref.current) ref.current.style.transform = `scale${axis}(${max > 0 ? Math.min(1, y / max) : 0})`;
  }), [axis]);
  return ref;
}

/** The pill navigation shared by the landing page and the planner, with a reading-progress line. */
export function SiteNav({ page }: { page: 'home' | 'planner' }) {
  const sections = page === 'home' ? HOME_SECTIONS.slice(1) : PLANNER_SECTIONS;
  const active = useActiveSection(sections.map((s) => s.id));
  const bar = useScrollProgress<HTMLSpanElement>('X');
  return (
    <nav className={`site-nav${page === 'planner' ? ' has-sections' : ''}`} aria-label="Main">
      <a className="site-logo" href="/">Clear Air Window</a>
      <ul className="site-links">
        {sections.map((s) => (
          <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}>{s.label}</a></li>
        ))}
      </ul>
      {page === 'home' ? (
        <a className="pill pill-solid" href="/planner/">
          Open planner <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span>
        </a>
      ) : (
        <a className="pill pill-ghost" href="/">Home</a>
      )}
      <span className="nav-progress" ref={bar} aria-hidden="true" />
    </nav>
  );
}

/** Landing page: a rail of section dots on the right edge, filled as you read; click a dot to jump. */
export function ProgressRail() {
  const active = useActiveSection(HOME_SECTIONS.map((s) => s.id));
  const fill = useScrollProgress<HTMLSpanElement>('Y');
  return (
    <nav className="rail" aria-label="Sections">
      <span className="rail-track" aria-hidden="true"><span className="rail-fill" ref={fill} /></span>
      <ol>
        {HOME_SECTIONS.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}>
              <span className="rail-label">{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 11.5l7-7M6 4.5h5.5V10" />
    </svg>
  );
}
