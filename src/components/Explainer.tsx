import { t } from '../i18n';

export function Explainer() {
  return (
    <aside className="explainer" aria-labelledby="how-title">
      <h2 id="how-title">{t('How grounds are compared')}</h2>
      <p>
        {t('Every station reading is weighted by distance (a station 2 km away counts half as much as one next door) and by age (a reading loses half its weight every 90 minutes). The weighted readings give the estimate.')}
      </p>
      <p>
        {t('The total weight tells us how much evidence we have. Little evidence means a wide range, and the table ranks grounds by the top of that range. A ground with a monitor next door that reported ten minutes ago can win with a narrow range; a ground with one distant reading from hours ago has to look clearly better to beat it.')}
      </p>
      <p>
        {t('For timing, the Copernicus CAMS forecast gives the shape of the day. We scale it to match what stations are measuring now, and that correction fades over the following hours.')}
      </p>
    </aside>
  );
}
