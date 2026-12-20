import { useCallback, useEffect, useState } from 'react';
import type { GroundStatus } from '../../shared/types';
import { deleteMyAlert, listMyAlerts, updateMyAlert, type MyAlert } from '../site/account';
import { usePlayer } from '../site/auth';
import { LEVELS } from './AlertForm';
import { t } from '../i18n';

const levelText = (v: number | null) => {
  const known = LEVELS.find((l) => l.value === v);
  return known ? t(known.label) : v != null ? t('PM2.5 {n} or lower', { n: v }) : '';
};

/** Signed in: the player's own alert emails, to change or turn off. */
export function MyAlerts({ grounds }: { grounds: GroundStatus[] }) {
  const { player } = usePlayer();
  const [alerts, setAlerts] = useState<MyAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!player) return;
    listMyAlerts().then((a) => { setAlerts(a); setError(null); }).catch((e) => setError((e as Error).message));
  }, [player]);
  useEffect(() => { setAlerts(null); load(); }, [load]);
  useEffect(() => {
    window.addEventListener('cav-alerts-changed', load);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('cav-alerts-changed', load); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  if (!player) return null;
  const name = (id: string) => t(grounds.find((g) => g.id === id)?.name ?? id);
  const active = alerts?.filter((a) => a.status === 'active') ?? [];
  const pending = alerts?.filter((a) => a.status === 'pending').length ?? 0;

  return (
    <section className="my-alerts" aria-labelledby="my-alerts-title">
      <h3 id="my-alerts-title">{t('Your alert emails')}</h3>
      <p className="my-alerts-who">{t('Sent to {email}', { email: player.email })}</p>
      {error && <p className="notice notice-error">{error}</p>}
      {!alerts && !error && <p className="my-alerts-empty">{t('Loading…')}</p>}
      {alerts && !active.length && !pending && <p className="my-alerts-empty">{t("None yet. Sign up below and they'll show here, on any device you sign in on.")}</p>}
      <ul>
        {active.map((a) => (
          <li key={a.id}>
            {editing === a.id ? (
              <AlertEditor alert={a} grounds={grounds} onDone={(saved) => { setEditing(null); if (saved) setAlerts((list) => list?.map((x) => (x.id === saved.id ? saved : x)) ?? null); }} />
            ) : (
              <>
                <div className="my-alert-text">
                  <b>{a.groundIds.map(name).join(', ')}</b>
                  <span>{levelText(a.maxPm25)}</span>
                </div>
                <div className="my-alert-actions">
                  <button type="button" onClick={() => setEditing(a.id)}>{t('Change')}</button>
                  <button type="button" onClick={async () => {
                    if (!confirm(t('Stop these alert emails?'))) return;
                    try { await deleteMyAlert(a.id!); setAlerts((list) => list?.filter((x) => x.id !== a.id) ?? null); } catch (e) { setError((e as Error).message); }
                  }}>{t('Turn off')}</button>
                </div>
              </>
            )}
          </li>
        ))}
        {pending > 0 && (
          <li className="my-alert-pending">
            {pending === 1 ? t('One sign-up is waiting for you to confirm: click the link in the email from Clear Air Window. You can change it here after that.')
              : t('{n} sign-ups are waiting for you to confirm: click the link in the email from Clear Air Window. You can change it here after that.', { n: pending })}
          </li>
        )}
      </ul>
    </section>
  );
}

function AlertEditor({ alert, grounds, onDone }: { alert: MyAlert; grounds: GroundStatus[]; onDone: (saved: MyAlert | null) => void }) {
  const [picked, setPicked] = useState(alert.groundIds);
  const [level, setLevel] = useState(alert.maxPm25 ?? 90);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <form className="my-alert-edit" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { onDone(await updateMyAlert(alert.id!, picked, level)); } catch (err) { setError((err as Error).message); setBusy(false); }
    }}>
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
      {error && <p className="notice notice-error">{error}</p>}
      <div className="my-alert-actions">
        <button type="submit" className="is-primary" disabled={busy || !picked.length}>{busy ? t('Saving…') : t('Save')}</button>
        <button type="button" onClick={() => onDone(null)}>{t('Cancel')}</button>
      </div>
    </form>
  );
}
