import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { confirmSignUp, explain, resendCode, sendResetCode, setNewPassword, signIn, signUp } from './auth';
import './auth.css';

type Mode = 'signin' | 'signup' | 'confirm' | 'forgot' | 'forgot-code' | 'forgot-new';

const PASSWORD_RULE = 'At least 8 characters, with a letter and a number.';
const goodPassword = (p: string) => p.length >= 8 && /[a-z]/i.test(p) && /\d/.test(p);

/** Tell the page someone just signed in (the planner and landing page then offer the grounds nearest them). */
const announce = () => window.dispatchEvent(new Event('cav-signed-in'));

/**
 * Sign in, create an account, confirm the email with a code, and reset a forgotten password with a code.
 * A native <dialog>: focus stays inside, Escape closes it, and it works the same with a keyboard or a screen reader.
 */
export function AuthDialog({ open, onClose, start = 'signin' }: { open: boolean; onClose: () => void; start?: Mode }) {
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

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setMode(start); setError(null); setNote(null); setCode(''); setPassword(''); setPassword2(''); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open, start]);

  const go = (m: Mode) => { setMode(m); setError(null); setNote(null); };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(explain(e)); } finally { setBusy(false); }
  };
  const finish = () => { announce(); onClose(); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'signin') run(async () => {
      const r = await signIn(email, password);
      if (r === 'confirm') { go('confirm'); setNote(`Your email isn't confirmed yet. We've sent a new code to ${email.trim()}.`); } else finish();
    });
    if (mode === 'signup') {
      if (!goodPassword(password)) { setError(PASSWORD_RULE); return; }
      if (password !== password2) { setError('The two passwords don\'t match.'); return; }
      run(async () => { await signUp(email, password, name); go('confirm'); setNote(`We've emailed a 6-digit code to ${email.trim()}. It can take a minute; check spam too.`); });
    }
    if (mode === 'confirm') run(async () => { await confirmSignUp(email, code, password || undefined); finish(); });
    if (mode === 'forgot') run(async () => { await sendResetCode(email); setCode(''); go('forgot-code'); setNote(`If there's an account for ${email.trim()}, a 6-digit code is on its way. It can take a minute; check spam too.`); });
    if (mode === 'forgot-code') {
      if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the email.'); return; }
      go('forgot-new');
    }
    if (mode === 'forgot-new') {
      if (!goodPassword(password)) { setError(PASSWORD_RULE); return; }
      if (password !== password2) { setError('The two passwords don\'t match.'); return; }
      run(async () => {
        try { await setNewPassword(email, code, password); } catch (e) {
          const n = (e as { name?: string })?.name;
          if (n === 'CodeMismatchException' || n === 'ExpiredCodeException') { setMode('forgot-code'); }
          throw e;
        }
        await signIn(email, password);
        finish();
      });
    }
  };

  const titles: Record<Mode, string> = {
    signin: 'Sign in', signup: 'Create an account', confirm: 'Confirm your email',
    forgot: 'Forgot your password?', 'forgot-code': 'Enter the code', 'forgot-new': 'Choose a new password',
  };
  const buttons: Record<Mode, string> = {
    signin: 'Sign in', signup: 'Create account', confirm: 'Confirm and sign in',
    forgot: 'Email me a code', 'forgot-code': 'Verify code', 'forgot-new': 'Save password and sign in',
  };
  const field = (label: string, input: ReactNode, hint?: string) => (
    <label className="auth-field"><span>{label}</span>{input}{hint && <small>{hint}</small>}</label>
  );
  const emailField = field('Email', <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />);
  const codeField = field('6-digit code', <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} required value={code}
    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="auth-code" />);

  return (
    <dialog ref={ref} className="auth" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="auth-title">
      <form onSubmit={submit} className="auth-card" noValidate>
        <button type="button" className="auth-x" onClick={onClose} aria-label="Close">×</button>
        <h2 id="auth-title">{titles[mode]}</h2>
        {mode === 'signin' && <p className="auth-lead">Sign in and we'll show the grounds closest to you first.</p>}
        {mode === 'signup' && <p className="auth-lead">Free. We only use your email to sign you in and for the alerts you ask for.</p>}
        {mode === 'forgot' && <p className="auth-lead">We'll email you a one-time code to verify it's you, then you can set a new password.</p>}
        {mode === 'forgot-new' && <p className="auth-lead">For {email.trim()}.</p>}
        {note && <p className="auth-note" role="status">{note}</p>}

        {(mode === 'signin' || mode === 'signup' || mode === 'forgot') && emailField}
        {mode === 'signup' && field('Name (optional)', <input autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} />)}
        {(mode === 'signin' || mode === 'signup' || mode === 'forgot-new') && field(mode === 'forgot-new' ? 'New password' : 'Password',
          <input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />,
          mode === 'signin' ? undefined : PASSWORD_RULE)}
        {(mode === 'signup' || mode === 'forgot-new') && field('Repeat password', <input type="password" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />)}
        {(mode === 'confirm' || mode === 'forgot-code') && codeField}

        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="auth-submit" disabled={busy}>{busy ? 'One moment…' : buttons[mode]}</button>

        <div className="auth-links">
          {mode === 'signin' && <>
            <button type="button" onClick={() => go('forgot')}>Forgot password?</button>
            <span>New here? <button type="button" onClick={() => go('signup')}>Create an account</button></span>
          </>}
          {mode === 'signup' && <span>Have an account? <button type="button" onClick={() => go('signin')}>Sign in</button></span>}
          {mode === 'confirm' && <button type="button" onClick={() => run(async () => { await resendCode(email); setNote(`New code sent to ${email.trim()}.`); })}>Send a new code</button>}
          {mode === 'forgot-code' && <button type="button" onClick={() => run(async () => { await sendResetCode(email); setNote(`New code sent to ${email.trim()}.`); })}>Send a new code</button>}
          {mode.startsWith('forgot') && <button type="button" onClick={() => go('signin')}>Back to sign in</button>}
        </div>
      </form>
    </dialog>
  );
}
