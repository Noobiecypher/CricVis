import { useEffect, useRef } from 'react';
import { onScrollFrame } from './scrolling';
import { useActiveSection } from './useInView';
import { ThemeToggle } from './ThemeToggle';
import { AccountButton } from './AccountButton';
import { HOME, PLANNER } from '../paths';
import { LangToggle } from './LangToggle';
import { k, t } from '../i18n';

type Link = { id: string; label: string };
export const HOME_SECTIONS: Link[] = [
  { id: 'top', label: k('Live now') },
  { id: 'how', label: k('How it works') },
  { id: 'grounds', label: k('Grounds') },
  { id: 'results', label: k('In numbers') },
  { id: 'alerts', label: k('Alerts') },
];
const PLANNER_SECTIONS: Link[] = [
  { id: 'pick', label: k('Pick') },
  { id: 'hours', label: k('72 hours') },
  { id: 'grounds', label: k('Grounds') },
  { id: 'map', label: k('Map') },
  { id: 'alerts', label: k('Alerts') },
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
    <nav className={`site-nav${page === 'planner' ? ' has-sections' : ''}`} aria-label={t('Main')}>
      <a className="site-logo" href={HOME}>Clear Air Window</a>
      <ul className="site-links">
        {sections.map((s) => (
          <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}>{t(s.label)}</a></li>
        ))}
      </ul>
      <LangToggle />
      <ThemeToggle />
      <AccountButton />
      {page === 'home' ? (
        <a className="pill pill-solid" href={PLANNER}>
          <span className="nav-long">{t('Open planner')}</span><span className="nav-short">{t('Planner')}</span> <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span>
        </a>
      ) : (
        <a className="pill pill-ghost" href={HOME}>{t('Home')}</a>
      )}
      <span className="nav-progress" ref={bar} aria-hidden="true" />
    </nav>
  );
}

/** Landing page: a compact stack of section dashes on the right edge; the current one is long and green. Click to jump. */
export function ProgressRail() {
  const active = useActiveSection(HOME_SECTIONS.map((s) => s.id));
  return (
    <nav className="rail" aria-label={t('Sections')}>
      <ol>
        {HOME_SECTIONS.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}>
              <span className="rail-label">{t(s.label)}</span>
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
