import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';

export default function ForgotPassword() {
  const nav = useNavigate();
  const { state, search } = useLocation();
  const [email, setEmail] = useState((state as { email?: string } | null)?.email ?? '');
  const [token, setToken] = useState('');
  const [otp, setOtp] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (token && password !== confirm) return setError('Passwords do not match');
    setBusy(true);
    try {
      if (!token) setToken((await api.forgotPassword(email)).resetToken);
      else { await api.resetPassword(email, otp, password, token); nav('/login' + search, { state: { notice: 'Password changed. Please log in.' } }); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); } finally { setBusy(false); }
  }

  return <main className="auth"><section className="auth-card">
    <img className="auth-logo" src="/dsa-tracker-logo.png" alt="DSA Tracker"/><span className="eyebrow">DSA TRACKER</span>
    <h1>Reset password</h1>
    <p className="muted">{token ? `If ${email} has an account, we sent it a 6-digit code. It expires in 10 minutes.` : 'We will email you a code to reset your password.'}</p>
    <form onSubmit={submit}>
      <label>Email<input type="email" required disabled={!!token} value={email} onChange={e => setEmail(e.target.value)}/></label>
      {token && <>
        <label>Verification code<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}/></label>
        <label>New password<input type="password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)}/></label>
        <label>Confirm new password<input type="password" minLength={8} required value={confirm} onChange={e => setConfirm(e.target.value)}/></label>
      </>}
      {error && <div className="error">{error}</div>}
      <button disabled={busy}>{busy ? 'Please wait...' : token ? 'Change password' : 'Send verification code'}</button>
      {token && <button type="button" className="link-button" disabled={busy} onClick={() => { setToken(''); setOtp(''); setError(''); }}>Change email / resend code</button>}
    </form>
    <p className="switch"><Link to={'/login' + search}>Back to log in</Link></p>
  </section></main>;
}
