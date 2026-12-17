import { useCallback, useEffect, useState } from 'react';
import { loadStatus, type LoadedStatus } from '../api';

/** Loads /status, refreshes every 5 minutes, and re-renders once a minute so "N min ago" stays true. */
export function useStatus() {
  const [state, setState] = useState<LoadedStatus | null>(null);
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
