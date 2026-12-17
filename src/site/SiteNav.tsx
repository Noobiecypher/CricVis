/** The pill navigation shared by the landing page and the planner. */
export function SiteNav({ page }: { page: 'home' | 'planner' }) {
  const home = page === 'home' ? '' : '/';
  return (
    <nav className="site-nav" aria-label="Main">
      <a className="site-logo" href="/">Clear Air Window</a>
      <ul className="site-links">
        <li><a href={`${home}#how`}>How it works</a></li>
        <li><a href={`${home}#grounds`}>Grounds</a></li>
        <li><a href={page === 'home' ? '#alerts' : '#alerts'}>Alerts</a></li>
      </ul>
      {page === 'home' ? (
        <a className="pill pill-solid" href="/planner/">
          Open planner <span className="pill-icon" aria-hidden="true"><ArrowIcon /></span>
        </a>
      ) : (
        <a className="pill pill-ghost" href="/">Home</a>
      )}
    </nav>
  );
}

export function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 11.5l7-7M6 4.5h5.5V10" />
    </svg>
  );
}
