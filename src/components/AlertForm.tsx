import { useEffect, useState, type FormEvent } from 'react';
import type { GroundStatus } from '../../shared/types';
import { subscribe } from '../api';
import { idToken, usePlayer } from '../site/auth';
import { useFavourites } from '../site/account';
import { MyAlerts } from './MyAlerts';
import { k, t } from '../i18n';

export const LEVELS = [
  { value: 60, label: k('Satisfactory or better (60)') },
  { value: 90, label: k('Moderate or better (90)') },
  { value: 120, label: k('Poor or better (120)') },
];

export function AlertForm({ grounds }: { grounds: GroundStatus[] }) {
  const { player } = usePlayer();
  const favs = useFavourites();
  const [email, setEmail] = useState('');
  const [picked, setPicked] = useState<string[]>(() => grounds.slice(0, 2).map((g) => g.id));
  // Signed in: alerts go to the account's email, and starred grounds are ticked to start with.
  useEffect(() => { if (player) setEmail(player.email); }, [player]);
  useEffect(() => { if (favs.length) setPicked(favs); }, [favs]);
  const [level, setLevel] = useState(90);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ kind: 'ok', text: await subscribe(email, picked, level, await idToken().catch(() => null)) });
      window.dispatchEvent(new Event('cav-alerts-changed'));
    } catch (err) {
      setStatus({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <MyAlerts grounds={grounds} />
    <form className="alerts" onSubmit={onSubmit}>
      <div className="section-head">
        <h2>{t('Email me when it clears')}</h2>
        <p>{t("We check every 15 minutes and email you once a ground's cautious reading drops to your level during practice hours.")}</p>
      </div>
      <fieldset>
        <legend>{t('Grounds')}</legend>
        <div className="chips chips-scroll">
          {grounds.map((g) => (
            <label key={g.id} className="chip">
              <input type="checkbox" checked={picked.includes(g.id)} onChange={() => toggle(g.id)} />
              <span>{t(g.name)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span>{t('Alert me at')}</span>
        <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
          {LEVELS.map((l) => <option key={l.value} value={l.value}>{t(l.label)}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{t('Email')}</span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="captain@college.ac.in"
          readOnly={!!player} title={player ? t('Your account email') : undefined} />
      </label>
      <button type="submit" className="primary" disabled={busy || !picked.length}>{busy ? t('Signing up…') : t('Sign up for alerts')}</button>
      {status && <p className={`notice notice-${status.kind}`} role="status">{status.text}</p>}
      {!player && <p className="alerts-account">{t('Signed in, you can see, change and turn off your alerts from any device.')} <button type="button" className="text-btn" onClick={() => window.dispatchEvent(new CustomEvent('cav-open-signin', { detail: t('Sign in to manage your alert emails from any device.') }))}>{t('Sign in')}</button></p>}
    </form>
    </>
  );
}
