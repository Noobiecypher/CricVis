import type { City } from '../cities';
import { t, tx } from '../i18n';

export interface CityChoice { city: City | null; counts: { c: City; n: number }[]; total: number; onCity: (c: City | null) => void }

/** The city filter, styled like the other controls beside it. */
export function CityPicker({ city, counts, total, onCity }: CityChoice) {
  return (
    <label className={`seg seg-select seg-cityselect${city ? ' is-set' : ''}`}>
      <span className="seg-label">{t('City')}</span>
      <select value={city ?? ''} onChange={(e) => onCity((e.target.value || null) as City | null)}>
        <option value="">{t('All Delhi NCR ({n})', { n: total })}</option>
        {counts.map(({ c, n }) => <option key={c} value={c}>{t(c)} ({n})</option>)}
      </select>
    </label>
  );
}

/** Says which city is on show, with a way back to the whole NCR. Nothing when no city is picked. */
export function CityBadge({ city, n, onClear, className = '' }: { city: City | null; n: number; onClear: () => void; className?: string }) {
  if (!city) return null;
  return (
    <span className={`city-badge ${className}`}>
      <span className="city-badge-pin" aria-hidden="true" />
      {n === 1 ? tx('Showing {city} · 1 ground', { city: <b>{t(city)}</b> }) : tx('Showing {city} · {n} grounds', { city: <b>{t(city)}</b>, n })}
      <button type="button" onClick={onClear} aria-label={t('Stop filtering by {city}; show all of Delhi NCR', { city: t(city) })}>{t('Show all NCR')}</button>
    </span>
  );
}
