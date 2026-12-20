import { memo } from 'react';
import { aqiFromPm25, bandFor } from '../../shared/aqi';
import { isScrolling } from '../site/scrolling';
import type { GroundStatus } from '../../shared/types';
import { ago, fmt } from '../format';
import { RangeBar } from './RangeBar';
import { GroundTravel } from './GroundTravel';
import { kmText } from '../nearMe';
import { StarButton } from './StarButton';
import { GroundWeather } from './GroundWeather';
import { k, t } from '../i18n';
import { reasonText } from '../wording';

const CONF_TEXT = { high: k('Solid data'), medium: k('Patchy data'), low: k('Thin data'), none: k('None data') } as const;

/** Grounds ranked by the cautious (upper) estimate, scorecard style. */
export const Scorecard = memo(function Scorecard({ grounds, distances = null, selected, onSelect, hovered = null, onHover }: {
  grounds: GroundStatus[];
  /** Set when "Near me" is on: the list is then nearest first, and each row says how far. */
  distances?: Map<string, number> | null;
  selected: string | null;
  onSelect: (id: string) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
}) {
  return (
    <section className="scorecard" id="grounds" aria-labelledby="score-title">
      <div className="section-head">
        <h2 id="score-title">{t('Grounds right now')}</h2>
        {distances
          ? <p>{t('Nearest to you first. The number on each ground is still its air-quality rank: ranked by the worst plausible reading, so old or distant data never flatters a ground.')}</p>
          : <p>{t('Ranked by the worst plausible reading, not the best guess, so a ground never climbs the table just because its only data is old or far away.')}</p>}
      </div>
      <ol className="score-list">
        {grounds.map((g) => {
          const e = g.estimate;
          const top = e.contributions[0];
          const band = bandFor(e.pm25);
          return (
            <li key={g.id} id={`score-${g.id}`} className={`score-row${selected === g.id ? ' is-selected' : ''}${hovered === g.id ? ' is-hover' : ''}`}
              onMouseEnter={() => { if (!isScrolling()) onHover?.(g.id); }} onMouseLeave={() => onHover?.(null)}>
              <StarButton id={g.id} name={g.name} className="score-star" />
              <button type="button" className="score-hit" onClick={() => onSelect(selected === g.id ? '' : g.id)} aria-expanded={selected === g.id} aria-pressed={selected === g.id}>
                <span className="score-rank">{g.rank}</span>
                <span className="score-name">
                  <strong>{t(g.name)}</strong>
                  <span>{t(g.campus)}{distances?.has(g.id) && <b className="score-km"> · 📍 {t('{km} away', { km: kmText(distances.get(g.id)!) })}</b>}</span>
                </span>
                <span className="score-value">
                  <strong style={{ color: band.color }}>{fmt(e.pm25)}{e.pm25 != null && <em className="score-aqi">AQI {aqiFromPm25(e.pm25)}</em>}</strong>
                  <span>{e.low != null ? `${fmt(e.low)}–${fmt(e.high)} µg/m³` : t('no estimate')}</span>
                </span>
                <span className="score-bar"><RangeBar value={e.pm25} low={e.low} high={e.high} /></span>
                <span className={`score-conf conf-${e.confidenceLabel}`}>
                  <strong>{t(CONF_TEXT[e.confidenceLabel])}</strong>
                  <span>{top ? `${t('{n} km', { n: top.distanceKm.toFixed(1) })}, ${ago(new Date(Date.parse(g.updatedAt) - top.ageMinutes * 60000).toISOString())}` : t('model only')}</span>
                </span>
              </button>
              {selected === g.id && (
                <div className="score-detail">
                  <p>{reasonText(g)} {t(g.advice)}</p>
                  <GroundWeather g={g} />
                  {g.contact && (
                    <p className="contact">
                      {g.contact.phone
                        ? <>{t('Book or check the ground:')} <a href={`tel:${g.contact.phone.replace(/[^+\d]/g, '')}`}>{g.contact.phone}</a>, {t(g.contact.label)}{t('.')} </>
                        : <>{t(g.contact.label)}{t('.')} </>}
                      <a href={g.contact.source} target="_blank" rel="noreferrer">{g.contact.phone ? t('Source') : t('Website')}</a>
                    </p>
                  )}
                  <GroundTravel g={g} />
                  {e.contributions.length > 0 && (
                    <table className="contrib">
                      <caption className="sr-only">{t('Stations used for {name}', { name: t(g.name) })}</caption>
                      <thead><tr><th scope="col">{t('Station')}</th><th scope="col">{t('Distance')}</th><th scope="col">{t('Reported')}</th><th scope="col">PM2.5</th><th scope="col">{t('Share of estimate')}</th></tr></thead>
                      <tbody>
                        {e.contributions.slice(0, 5).map((c) => {
                          const share = c.weight / (e.evidence + (e.usedModel ? 0.12 : 0));
                          return (
                            <tr key={c.stationId}>
                              <td>{c.name}</td>
                              <td>{t('{n} km', { n: c.distanceKm.toFixed(1) })}</td>
                              <td>{ago(new Date(Date.parse(g.updatedAt) - c.ageMinutes * 60000).toISOString())}</td>
                              <td>{fmt(c.pm25)}</td>
                              <td><span className="share" style={{ ['--share' as string]: `${Math.round(share * 100)}%` }}>{Math.round(share * 100)}%</span></td>
                            </tr>
                          );
                        })}
                        {e.usedModel && (
                          <tr className="contrib-model">
                            <td>{t('Forecast model (CAMS)')}</td><td>{t('at the ground')}</td><td>{t('this hour')}</td><td>{fmt(g.modelNowPm25)}</td>
                            <td><span className="share" style={{ ['--share' as string]: `${Math.round((0.12 / (e.evidence + 0.12)) * 100)}%` }}>{Math.round((0.12 / (e.evidence + 0.12)) * 100)}%</span></td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
});
