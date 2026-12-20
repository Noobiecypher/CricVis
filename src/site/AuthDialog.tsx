import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { confirmSignUp, explain, googleAvailable, googleClientId, redirectError, resendCode, sendResetCode, setNewPassword, signIn, signInWithGoogle, signInWithGoogleToken, signUp } from './auth';
import { drawGoogleButton } from './google';
import './auth.css';
import { k, t } from '../i18n';

type Mode = 'signin' | 'signup' | 'confirm' | 'forgot' | 'forgot-code' | 'forgot-new';

const PASSWORD_RULE = k('At least 8 characters, with a letter and a number.');
const goodPassword = (p: string) => p.length >= 8 && /[a-z]/i.test(p) && /\d/.test(p);

/** Tell the page someone just signed in (the planner and landing page then offer the grounds nearest them). */
const announce = () => window.dispatchEvent(new Event('cav-signed-in'));

/**
 * Sign in, create an account, confirm the email with a code, and reset a forgotten password with a code.
 * A native <dialog>: focus stays inside, Escape closes it, and it works the same with a keyboard or a screen reader.
 */
export function AuthDialog({ open, onClose, start = 'signin', reason = null }: { open: boolean; onClose: () => void; start?: Mode; reason?: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>(start);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [google, setGoogle] = useState(false);
  useEffect(() => { googleAvailable().then(setGoogle); }, []);
  // Google's own button when it is switched on; if its script can't load, ours below still works.
  const [clientId, setClientId] = useState<string | null>(null);
  useEffect(() => { googleClientId().then(setClientId); }, []);
  const googleBox = useRef<HTMLDivElement>(null);
  const offerGoogle = google && (mode === 'signin' || mode === 'signup');
  const onGoogle = useRef<(token: string, nonce: string) => void>(() => {});
  useEffect(() => {
    if (!open || !offerGoogle || !clientId || !googleBox.current) return;
    drawGoogleButton(googleBox.current, clientId, (token, nonce) => onGoogle.current(token, nonce)).catch(() => setClientId(null));
  }, [open, offerGoogle, clientId]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setMode(start); setError(redirectError); setNote(reason); setCode(''); setPassword(''); setPassword2(''); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open, start, reason]);

  const go = (m: Mode) => { setMode(m); setError(null); setNote(null); };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(explain(e)); } finally { setBusy(false); }
  };
  const finish = () => { announce(); onClose(); };
  onGoogle.current = (token, nonce) => run(async () => { await signInWithGoogleToken(token, nonce); finish(); });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'signin') run(async () => {
      const r = await signIn(email, password);
      if (r === 'confirm') { go('confirm'); setNote(t("Your email isn't confirmed yet. We've sent a new code to {email}.", { email: email.trim() })); } else finish();
    });
    if (mode === 'signup') {
      if (!goodPassword(password)) { setError(t(PASSWORD_RULE)); return; }
      if (password !== password2) { setError(t("The two passwords don't match.")); return; }
      run(async () => { await signUp(email, password, name); go('confirm'); setNote(t("We've emailed a 6-digit code to {email}. It can take a minute; check spam too.", { email: email.trim() })); });
    }
    if (mode === 'confirm') run(async () => { await confirmSignUp(email, code); finish(); });
    if (mode === 'forgot') run(async () => { await sendResetCode(email); setCode(''); go('forgot-code'); setNote(t("If there's an account for {email}, a 6-digit code is on its way. It can take a minute; check spam too.", { email: email.trim() })); });
    if (mode === 'forgot-code') {
      if (!/^\d{6}$/.test(code.trim())) { setError(t('Enter the 6-digit code from the email.')); return; }
      go('forgot-new');
    }
    if (mode === 'forgot-new') {
      if (!goodPassword(password)) { setError(t(PASSWORD_RULE)); return; }
      if (password !== password2) { setError(t("The two passwords don't match.")); return; }
      run(async () => {
        try { await setNewPassword(email, code, password); } catch (e) {
          if ((e as { code?: string })?.code === 'otp_expired') { setMode('forgot-code'); }
          throw e;
        }
        finish();
      });
    }
  };

  const titles: Record<Mode, string> = {
    signin: t('Sign in'), signup: t('Create an account'), confirm: t('Confirm your email'),
    forgot: t('Forgot your password?'), 'forgot-code': t('Enter the code'), 'forgot-new': t('Choose a new password'),
  };
  const buttons: Record<Mode, string> = {
    signin: t('Sign in'), signup: t('Create account'), confirm: t('Confirm and sign in'),
    forgot: t('Email me a code'), 'forgot-code': t('Verify code'), 'forgot-new': t('Save password and sign in'),
  };
  const field = (label: string, input: ReactNode, hint?: string) => (
    <label className="auth-field"><span>{label}</span>{input}{hint && <small>{hint}</small>}</label>
  );
  const emailField = field(t('Email'), <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />);
  const codeField = field(t('6-digit code'), <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} required value={code}
    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="auth-code" />);

  return (
    <dialog ref={ref} className="auth" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="auth-title">
      <form onSubmit={submit} className="auth-card" noValidate>
        <button type="button" className="auth-x" onClick={onClose} aria-label={t('Close')}>×</button>
        <h2 id="auth-title">{titles[mode]}</h2>
        {mode === 'signin' && <p className="auth-lead">{t("Sign in and we'll show the grounds closest to you first.")}</p>}
        {mode === 'signup' && <p className="auth-lead">{t('Free. We only use your email to sign you in and for the alerts you ask for.')}</p>}
        {mode === 'forgot' && <p className="auth-lead">{t("We'll email you a one-time code to verify it's you, then you can set a new password.")}</p>}
        {mode === 'forgot-new' && <p className="auth-lead">{t('For {email}.', { email: email.trim() })}</p>}
        {note && <p className="auth-note" role="status">{note}</p>}
        {offerGoogle && (
          <>
            {clientId ? <div ref={googleBox} className="auth-google-box" /> : <button type="button" className="auth-google" disabled={busy} onClick={() => run(signInWithGoogle)}>
              <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              {t('Continue with Google')}
            </button>}
            <p className="auth-or" aria-hidden="true"><span>{t('or with email')}</span></p>
          </>
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'forgot') && emailField}
        {mode === 'signup' && field(t('Name (optional)'), <input autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />)}
        {(mode === 'signin' || mode === 'signup' || mode === 'forgot-new') && field(mode === 'forgot-new' ? t('New password') : t('Password'),
          <input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />,
          mode === 'signin' ? undefined : t(PASSWORD_RULE))}
        {(mode === 'signup' || mode === 'forgot-new') && field(t('Repeat password'), <input type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />)}
        {(mode === 'confirm' || mode === 'forgot-code') && codeField}

        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="auth-submit" disabled={busy}>{busy ? t('One moment…') : buttons[mode]}</button>

        <div className="auth-links">
          {mode === 'signin' && <>
            <button type="button" onClick={() => go('forgot')}>{t('Forgot password?')}</button>
            <span>{t('New here?')} <button type="button" onClick={() => go('signup')}>{t('Create an account')}</button></span>
          </>}
          {mode === 'signup' && <span>{t('Have an account?')} <button type="button" onClick={() => go('signin')}>{t('Sign in')}</button></span>}
          {mode === 'confirm' && <button type="button" onClick={() => run(async () => { await resendCode(email); setNote(t('New code sent to {email}.', { email: email.trim() })); })}>{t('Send a new code')}</button>}
          {mode === 'forgot-code' && <button type="button" onClick={() => run(async () => { await sendResetCode(email); setNote(t('New code sent to {email}.', { email: email.trim() })); })}>{t('Send a new code')}</button>}
          {mode.startsWith('forgot') && <button type="button" onClick={() => go('signin')}>{t('Back to sign in')}</button>}
        </div>
      </form>
    </dialog>
  );
}
