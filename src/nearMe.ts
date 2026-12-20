import { useCallback, useEffect, useState } from 'react';
import { SESSION_KEY } from './paths';
import { t } from './i18n';

export type NearStatus = 'off' | 'asking' | 'on' | 'denied' | 'unavailable';
export interface Here { lat: number; lon: number }

/** Only whether "Near me" was switched on is remembered, never where you were. */
const KEY = 'cav-near-me';

/**
 * "Near me": the browser's location, asked for only when the player taps the button. The position stays on the
 * device (it is used to sort and measure in the page, never sent anywhere). If they had it on last time and the
 * browser still allows it, it comes back on by itself.
 */
export function useNearMe() {
  const [status, setStatus] = useState<NearStatus>('off');
  const [here, setHere] = useState<Here | null>(null);

  const ask = useCallback(() => {
    if (!('geolocation' in navigator)) { setStatus('unavailable'); return; }
    setStatus('asking');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere({ lat: p.coords.latitude, lon: p.coords.longitude });
        setStatus('on');
        try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
      },
      (err) => {
        setHere(null);
        setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
        try { localStorage.removeItem(KEY); } catch { /* ignore */ }
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 },
    );
  }, []);

  const off = useCallback(() => {
    setHere(null);
    setStatus('off');
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }, []);

  // Signing in is the moment to put the closest grounds first: ask for the location then.
  useEffect(() => {
    window.addEventListener('cav-signed-in', ask);
    return () => window.removeEventListener('cav-signed-in', ask);
  }, [ask]);

  useEffect(() => {
    let wanted = false;
    try {
      wanted = localStorage.getItem(KEY) === '1'
        || localStorage.getItem(SESSION_KEY) != null;
    } catch { /* ignore */ }
    if (!wanted || !navigator.permissions) return;
    navigator.permissions.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') ask(); }).catch(() => {});
  }, [ask]);

  return { status, here, ask, off };
}

/** "850 m" / "3.2 km" / "14 km". */
export const kmText = (km: number) => (km < 1 ? t('{n} m', { n: Math.round(km * 20) * 50 }) : t('{n} km', { n: km < 10 ? km.toFixed(1) : Math.round(km) }));
