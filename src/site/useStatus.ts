import { useCallback, useEffect, useState } from 'react';
import { cachedStatus, loadStatus, type LoadedStatus } from '../api';

/**
 * Loads /status, refreshes every 5 minutes, and re-renders once a minute so "N min ago" stays true.
 * Starts from this browser's last answer (under 3 hours old), so the page fills in at once and updates when the fresh one lands.
 */
export function useStatus() {
  const [state, setState] = useState<LoadedStatus | null>(() => cachedStatus());
  const [error, setError] = useState<string | null>(null);
  const [, tick] = useState(0);

  const refresh = useCallback(() => {
    loadStatus().then((s) => { setState(s); setError(null); }).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 5 * 60 * 1000);
    const clock = setInterval(() => tick((n) => n + 1), 60 * 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [refresh]);

  return { state, error };
}
