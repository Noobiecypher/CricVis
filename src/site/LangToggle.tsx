import { lang, switchLanguage } from '../i18n';
import './lang.css';

/** Switches the whole site between English and Hindi. Each language's name is written in that language. */
export function LangToggle() {
  const to = lang === 'hi' ? 'en' : 'hi';
  return (
    <button type="button" className="lang-toggle" lang={to} onClick={() => switchLanguage(to)}
      aria-label={to === 'hi' ? 'हिन्दी में देखें' : 'View in English'} title={to === 'hi' ? 'हिन्दी में देखें' : 'View in English'}>
      <span className="lang-long">{to === 'hi' ? 'हिन्दी' : 'English'}</span>
      <span className="lang-short" aria-hidden="true">{to === 'hi' ? 'हि' : 'EN'}</span>
    </button>
  );
}
