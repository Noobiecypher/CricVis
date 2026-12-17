import type { AccuracySummary } from '../../shared/accuracy';
import { ACTUAL_MAX_KM, BUCKETS, MIN_PAIRS, type BucketScore } from '../../shared/accuracy';
import { ago } from '../format';
import './accuracy.css';

/** The day we started keeping score, for the "still collecting" message. */
const STARTED = '17 Dec 2026';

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
        <h2 id="acc-title">How accurate we've been</h2>
        <p>
          Every hour we save what we forecast for each ground, then check it against the nearest air monitor
          (within {ACTUAL_MAX_KM} km) when that hour comes. A forecast counts as close if it was within ±{within} µg/m³.
        </p>
      </div>
      {!scored.length ? (
        <p className="acc-collecting">
          <span className="live-dot" aria-hidden="true" />
          Collecting: we started keeping score on {STARTED}.{' '}
          {accuracy?.pairs ? `${accuracy.pairs} forecast hours checked so far; ` : ''}
          the first numbers show once there are enough forecast hours to judge, starting with the next 6 hours.
        </p>
      ) : null}
      <ul className="acc-grid">
        {buckets.map((b) => (
          <li key={b.id} className={`acc-card${b.close == null ? ' is-empty' : ''}`}>
            <span className="acc-label">{b.label}</span>
            {b.close == null ? (
              <>
                <b className="acc-big">–</b>
                <span className="acc-sub">{b.pairs ? `${b.pairs} of ${MIN_PAIRS} hours checked` : 'Not enough yet'}</span>
              </>
            ) : (
              <>
                <b className="acc-big">{b.close}%</b>
                <span className="acc-sub">of hours within ±{within} µg/m³</span>
                <span className="acc-bars" aria-label={`Ours ${b.close}%, raw model ${b.modelClose}%`}>
                  <span className="acc-bar"><i style={{ width: `${b.close}%` }} /><em>Ours</em></span>
                  <span className="acc-bar acc-bar-model"><i style={{ width: `${b.modelClose ?? 0}%` }} /><em>Model alone {b.modelClose}%</em></span>
                </span>
                <span className="acc-facts">Right band {b.band}% · typical miss {b.mae} µg/m³ (model {b.modelMae}) · {b.pairs} hours</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {accuracy && (
        <p className="acc-foot">
          Last {accuracy.days} days{accuracy.grounds ? `, ${accuracy.grounds} grounds with a monitor close by` : ''}. Scored {ago(accuracy.updatedAt)}, every hour.
          Grounds with no monitor within {ACTUAL_MAX_KM} km cannot be checked, so they are left out.
        </p>
      )}
    </section>
  );
}
