import { useEffect, useRef, useState } from 'react';
import { alertLink } from '../api';
import { t } from '../i18n';
import '../site/auth.css';

/** Opened from a link in an alert email. It waits for a tap, so a mail scanner opening the link changes nothing. */
function fromAddress() {
  const q = new URLSearchParams(location.search);
  for (const action of ['confirm', 'stop'] as const) {
    const token = q.get(`${action}-alert`);
    if (token) return { action, token };
  }
  return null;
}

export function AlertLink() {
  const [link] = useState(fromAddress);
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (link && !ref.current?.open) ref.current?.showModal(); }, [link]);
  if (!link) return null;

  const stop = link.action === 'stop';
  const close = () => {
    ref.current?.close();
    const url = new URL(location.href); // so a reload doesn't ask again
    url.searchParams.delete(`${link.action}-alert`);
    history.replaceState(history.state, '', url);
  };
  return (
    <dialog ref={ref} className="auth" onCancel={close} aria-labelledby="alert-link-title">
      <form className="auth-card" onSubmit={async (e) => {
        e.preventDefault();
        if (done) { close(); return; }
        setBusy(true); setError(null);
        try { setDone(await alertLink(link.action, link.token)); window.dispatchEvent(new Event('cav-alerts-changed')); }
        catch (err) { setError((err as Error).message); } finally { setBusy(false); }
      }}>
        <button type="button" className="auth-x" onClick={close} aria-label={t('Close')}>×</button>
        <h2 id="alert-link-title">{stop ? t('Stop these alert emails?') : t('Turn on your alerts')}</h2>
        {!done && <p className="auth-lead">{stop ? t("You won't get any more emails from this sign-up.") : t("We'll email you when your grounds clear, during practice hours.")}</p>}
        {done && <p className="auth-note" role="status">{done}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="auth-submit" disabled={busy}>{busy ? t('One moment…') : done ? t('Done') : stop ? t('Stop emails') : t('Turn on alerts')}</button>
      </form>
    </dialog>
  );
}
