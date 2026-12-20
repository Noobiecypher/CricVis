/**
 * Google's own sign-in button. Google hands the page a signed token directly, so its window names this site
 * rather than the address of our sign-in service.
 */
import { lang } from '../i18n';

interface GoogleId {
  initialize(o: { client_id: string; nonce: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, string | number>): void;
}
const googleId = () => (window as unknown as { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;

let script: Promise<GoogleId> | null = null;
function load(): Promise<GoogleId> {
  script ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://accounts.google.com/gsi/client${lang === 'en' ? '' : `?hl=${lang}`}`;
    s.async = true;
    s.onload = () => { const id = googleId(); if (id) resolve(id); else reject(new Error('Google sign-in did not load')); };
    s.onerror = () => reject(new Error('Google sign-in did not load'));
    document.head.append(s);
  });
  script.catch(() => { script = null; });
  return script;
}

/** Draws the button. `onToken` gets Google's token and the one-time value that proves it was made for this page. */
export async function drawGoogleButton(el: HTMLElement, clientId: string, onToken: (token: string, nonce: string) => void) {
  const id = await load();
  const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  id.initialize({
    client_id: clientId,
    nonce: [...hash].map((b) => b.toString(16).padStart(2, '0')).join(''),
    callback: (r) => onToken(r.credential, nonce),
  });
  el.replaceChildren();
  id.renderButton(el, {
    type: 'standard', text: 'continue_with', shape: 'pill', size: 'large', logo_alignment: 'center',
    theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline',
    width: Math.min(400, Math.max(200, Math.floor(el.clientWidth))),
  });
}
