import { HOME } from '../paths';
import { t, tx } from '../i18n';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-brand">
        <span className="site-logo">Clear Air Window</span>
        <p>{t("Cleaner hours for cricket practice in Delhi's winter smog. Not medical advice.")}</p>
        <p><a href={`${HOME}privacy/`}>{t('Privacy')}</a></p>
      </div>
      <dl className="site-credits">
        <div><dt>{t('Live readings')}</dt><dd>{tx('{link}, from CPCB, DPCC and IMD monitors', { link: <a href="https://openaq.org" target="_blank" rel="noreferrer">OpenAQ</a> })}</dd></div>
        <div><dt>{t('Forecast')}</dt><dd>{tx('{link} air-quality API (Copernicus CAMS)', { link: <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo</a> })}</dd></div>
        <div><dt>{t('Bands')}</dt><dd>{t("India's National Air Quality Index for PM2.5 (CPCB)")}</dd></div>
        <div><dt>{t('Map')}</dt><dd>&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> {t('contributors')}</dd></div>
        <div><dt>{t('Illustration')}</dt><dd>{t('The smog-over-the-ground scene is drawn for this site in SVG; no stock photos are used.')}</dd></div>
      </dl>
    </footer>
  );
}
