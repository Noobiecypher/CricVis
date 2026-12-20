import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './auth.css';
import { t } from '../i18n';
import { refreshPlayer, signOut, usePlayer, warmUp } from './auth';

const AuthDialog = lazy(() => import('./AuthDialog').then((m) => ({ default: m.AuthDialog })));

/** "Sign in" in the nav; once signed in, a round initial that opens a small account menu. */
export function AccountButton() {
  const { player, checked } = usePlayer();
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  // Anything on the page can ask for the box, e.g. a star tapped while signed out.
  useEffect(() => {
    const open = (e: Event) => { setReason((e as CustomEvent<string | null>).detail ?? null); setDialog(true); };
    window.addEventListener('cav-open-signin', open);
    return () => window.removeEventListener('cav-open-signin', open);
  }, []);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!checked) refreshPlayer(); }, [checked]);
  // ?signin in the address opens the box straight away (handy for links in emails).
  useEffect(() => { if (new URLSearchParams(location.search).has('signin')) setDialog(true); }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => { if (!wrap.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [menu]);

  const label = player ? (player.name || player.email) : '';
  return (
    <div className="nav-account" ref={wrap}>
      {player ? (
        <>
          <button type="button" className="nav-avatar" aria-haspopup="true" aria-expanded={menu} onClick={() => setMenu(!menu)}
            aria-label={t('Account: {name}', { name: label })} title={label}>{label.slice(0, 1).toUpperCase()}</button>
          {menu && (
            <div className="nav-menu">
              <span>{t('Signed in as')}</span>
              <b>{player.name ? `${player.name} (${player.email})` : player.email}</b>
              <button type="button" onClick={async () => { setMenu(false); await signOut(); }}>{t('Sign out')}</button>
            </div>
          )}
        </>
      ) : (
        <button type="button" className="pill pill-ghost nav-signin" onClick={() => { setReason(null); setDialog(true); }} onPointerEnter={warmUp} onFocus={warmUp} aria-label={t('Sign in')}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="7" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 17.5c.8-3.3 3.4-5 6.5-5s5.7 1.7 6.5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span className="nav-signin-text">{t('Sign in')}</span>
        </button>
      )}
      {dialog && (
        <Suspense fallback={null}>
          <AuthDialog open={dialog} reason={reason} onClose={() => { setDialog(false); setReason(null); }} />
        </Suspense>
      )}
    </div>
  );
}
