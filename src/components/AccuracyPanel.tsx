import type { AccuracySummary } from '../../shared/accuracy';
import { ACTUAL_MAX_KM, BUCKETS, MIN_PAIRS, type BucketScore } from '../../shared/accuracy';
import { ago } from '../format';
import { k, t } from '../i18n';
import './accuracy.css';

/** The day we started keeping score, for the "still collecting" message. */
const STARTED = k('17 Dec 2026');

/**
 * How close past forecasts came to what the nearest monitor then measured, ours against the raw model,
 * by how far ahead the forecast was made. Says plainly when there is not enough yet to judge.
 */
export function AccuracyPanel({ accuracy, variant = 'light' }: { accuracy: AccuracySummary | null | undefined; variant?: 'light' | 'dark' }) {
  const scored = accuracy?.buckets.filter((b) => b.close != null) ?? [];
  const within = accuracy?.closeWithin ?? 20;
  const buckets: BucketScore[] = accuracy?.buckets ?? BUCKETS.map((b) => ({ id: b.id, label: b.label, pairs: 0, close: null, modelClose: null, band: null, mae: null, modelMae: null }));
  return (
    <section className={`acc acc-${variant}`} aria-labelledby="acc-title" id="accuracy">
      <div className="section-head acc-head">
        <h2 id="acc-title">{t("How accurate we've been")}</h2>
        <p>
          {t('Every hour we save what we forecast for each ground, then check it against the nearest air monitor (within {km} km) when that hour comes. A forecast counts as close if it was within ±{within} µg/m³.', { km: ACTUAL_MAX_KM, within })}
        </p>
      </div>
      {!scored.length ? (
        <p className="acc-collecting">
          <span className="live-dot" aria-hidden="true" />
          {t('Collecting: we started keeping score on {date}.', { date: t(STARTED) })}{' '}
          {accuracy?.pairs ? `${t('{n} forecast hours checked so far;', { n: accuracy.pairs })} ` : ''}
          {t('the first numbers show once there are enough forecast hours to judge, starting with the next 6 hours.')}
        </p>
      ) : null}
      <ul className="acc-grid">
        {buckets.map((b) => (
          <li key={b.id} className={`acc-card${b.close == null ? ' is-empty' : ''}`}>
            <span className="acc-label">{t(b.label)}</span>
            {b.close == null ? (
              <>
                <b className="acc-big">–</b>
                <span className="acc-sub">{b.pairs ? t('{n} of {min} hours checked', { n: b.pairs, min: MIN_PAIRS }) : t('Not enough yet')}</span>
              </>
            ) : (
              <>
                <b className="acc-big">{b.close}%</b>
                <span className="acc-sub">{t('of hours within ±{within} µg/m³', { within })}</span>
                <span className="acc-bars" aria-label={t('Ours {a}%, raw model {b}%', { a: b.close, b: b.modelClose })}>
                  <span className="acc-bar"><i style={{ width: `${b.close}%` }} /><em>{t('Ours')}</em></span>
                  <span className="acc-bar acc-bar-model"><i style={{ width: `${b.modelClose ?? 0}%` }} /><em>{t('Model alone {n}%', { n: b.modelClose })}</em></span>
                </span>
                <span className="acc-facts">{t('Right band {band}% · typical miss {mae} µg/m³ (model {model}) · {n} hours', { band: b.band, mae: b.mae, model: b.modelMae, n: b.pairs })}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {accuracy && (
        <p className="acc-foot">
          {accuracy.grounds ? t('Last {days} days, {n} grounds with a monitor close by.', { days: accuracy.days, n: accuracy.grounds }) : t('Last {days} days.', { days: accuracy.days })}{' '}
          {t('Scored {ago}, every hour.', { ago: ago(accuracy.updatedAt) })}{' '}
          {t('Grounds with no monitor within {km} km cannot be checked, so they are left out.', { km: ACTUAL_MAX_KM })}
        </p>
      )}
    </section>
  );
}
