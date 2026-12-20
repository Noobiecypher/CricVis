import { PM25_BANDS } from '../../shared/aqi';
import { t } from '../i18n';

const SCALE_MAX = 300;
const pct = (v: number) => `${Math.min(100, (Math.max(0, v) / SCALE_MAX) * 100)}%`;

/** Point estimate with its plausible range, over the NAQI colour bands. */
export function RangeBar({ value, low, high }: { value: number | null; low: number | null; high: number | null }) {
  let prev = 0;
  return (
    <div className="rangebar" role="img" aria-label={value == null ? t('No estimate') : t('Estimate {n}, likely between {low} and {high} micrograms per cubic metre', { n: Math.round(value), low: Math.round(low!), high: Math.round(high!) })}>
      <div className="rangebar-track">
        {PM25_BANDS.map((b) => {
          const from = prev;
          const to = Math.min(b.max, SCALE_MAX);
          prev = to;
          if (from >= SCALE_MAX) return null;
          return <span key={b.category} className="rangebar-band" style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})`, background: b.color }} />;
        })}
      </div>
      {value != null && low != null && high != null && (
        <>
          <span className="rangebar-spread" style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }} />
          <span className="rangebar-point" style={{ left: pct(value) }} />
        </>
      )}
    </div>
  );
}
