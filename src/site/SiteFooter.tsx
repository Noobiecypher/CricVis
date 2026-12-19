import { HOME } from '../paths';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-brand">
        <span className="site-logo">Clear Air Window</span>
        <p>Cleaner hours for cricket practice in Delhi's winter smog. Not medical advice.</p>
        <p><a href={`${HOME}privacy/`}>Privacy</a></p>
      </div>
      <dl className="site-credits">
        <div><dt>Live readings</dt><dd><a href="https://openaq.org" target="_blank" rel="noreferrer">OpenAQ</a>, from CPCB, DPCC and IMD monitors</dd></div>
        <div><dt>Forecast</dt><dd><a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo</a> air-quality API (Copernicus CAMS)</dd></div>
        <div><dt>Bands</dt><dd>India's National Air Quality Index for PM2.5 (CPCB)</dd></div>
        <div><dt>Map</dt><dd>&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors</dd></div>
        <div><dt>Illustration</dt><dd>The smog-over-the-ground scene is drawn for this site in SVG; no stock photos are used.</dd></div>
      </dl>
    </footer>
  );
}
