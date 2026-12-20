import { toggleFavourite, useFavourites } from '../site/account';
import { t } from '../i18n';

/** ☆ / ★: star a ground so it is pinned to the top. Signed out, it offers to sign in. */
export function StarButton({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const on = useFavourites().includes(id);
  return (
    <button type="button" className={`star-btn${on ? ' is-on' : ''} ${className}`} aria-pressed={on}
      aria-label={on ? t('Unstar {name}', { name: t(name) }) : t('Star {name}', { name: t(name) })} title={on ? t('Starred: pinned to the top') : t('Star this ground')}
      onClick={(e) => { e.stopPropagation(); toggleFavourite(id); }}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
