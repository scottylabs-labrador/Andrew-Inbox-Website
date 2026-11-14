import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);

  // Supabase's built-in mailer only sends a few emails per hour; say what that means instead of the raw error
  const explain = (m: string) => /rate limit/i.test(m)
    ? 'Too many emails sent in the last hour, so no new email can go out yet. If you already have an account, sign in with your password instead (no email needed).'
    : /already registered|already exists/i.test(m) ? 'That email already has an account. Sign in instead.' : m;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) setMsg(/invalid login/i.test(error.message) ? 'Wrong email or password.' : explain(error.message));
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password: pw });
      if (error) { setMsg(explain(error.message)); if (/rate limit|already/i.test(error.message)) setMode('in'); }
      // Supabase answers a sign-up for an existing email with a fake success (no identities, no email sent)
      else if (data.user && (data.user.identities?.length ?? 0) === 0) { setMode('in'); setMsg('You already have an account with this email. Sign in with your password.'); }
      else if (!data.session) setMsg('Check your email to confirm your account, then sign in.');
    }
    setBusy(false);
  };
  const magic = async () => {
    if (!email) { setMsg('Enter your email first.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    setMsg(error ? explain(error.message) : 'Magic link sent. Check your email.'); setBusy(false);
  };

  const forgot = async () => {
    if (!email) { setMsg('Enter your email first, then tap “Forgot password?”.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMsg(error ? explain(error.message) : 'Check your email for a reset link. It brings you back here to set a new password.'); setBusy(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <form onSubmit={submit} className="card" style={{ width: 'min(380px,100%)', padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{ width: 20, height: 20, borderRadius: 6, background: 'var(--acc)', display: 'grid', placeItems: 'center' }}><div style={{ width: 7, height: 7, borderRadius: 2, background: '#0f0f12' }} /></div>
          <div style={{ fontWeight: 600, fontSize: 17 }}>Taskboard</div>
        </div>
        <div style={{ color: '#8d8d97', fontSize: 13 }}>{mode === 'in' ? 'Sign in to your board.' : 'Create your account.'}</div>
        <input className="inp" type="email" required placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
        <input className="inp" type="password" required minLength={6} placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        {msg && <div style={{ fontSize: 12.5, color: msg.startsWith('Magic') || msg.startsWith('Check') ? 'var(--green)' : 'oklch(0.72 0.17 25)' }}>{msg}</div>}
        <button className="btn-acc" disabled={busy} style={{ padding: 11 }}>{mode === 'in' ? 'Sign in' : 'Sign up'}</button>
        <button type="button" className="btn" onClick={magic} disabled={busy}>Email me a magic link</button>
        {mode === 'in' && <button type="button" onClick={() => void forgot()} disabled={busy} style={{ background: 'none', border: 0, color: '#a9a9b3', fontSize: 12.5, textDecoration: 'underline', textUnderlineOffset: 3 }}>Forgot password?</button>}
        <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }} style={{ background: 'none', border: 0, color: '#8d8d97', fontSize: 12.5 }}>
          {mode === 'in' ? 'No account? Sign up' : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}
