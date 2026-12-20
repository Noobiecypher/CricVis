import { useState } from 'react';
import { t } from '../i18n';

const KEY = 'cav-theme';
type Theme = 'light' | 'dark';

/** The theme now on the page (set before first paint by the script in each page's <head>). */
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** A sun/moon switch for dark mode. The choice is remembered on this device. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(current);
  const flip = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* private mode: still switches for this visit */ }
    setTheme(next);
  };
  const dark = theme === 'dark';
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label={t('Dark mode')} title={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      className="theme-toggle" onClick={flip}>
      <span className="theme-toggle-knob" aria-hidden="true">
        {dark ? (
          <svg viewBox="0 0 16 16" width="12" height="12"><path fill="currentColor" d="M10.6 1.3a6.5 6.5 0 1 0 4.1 9.9A5.6 5.6 0 0 1 10.6 1.3Z" /></svg>
        ) : (
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <circle cx="8" cy="8" r="3" fill="currentColor" stroke="none" />
            <path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3 3l1.1 1.1M11.9 11.9 13 13M3 13l1.1-1.1M11.9 4.1 13 3" />
          </svg>
        )}
      </span>
    </button>
  );
}
