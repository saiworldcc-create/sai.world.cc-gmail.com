import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { requestPasswordReset, resetPassword } from '../../services/api';

/**
 * Forgot password:
 *  1. No code in the link -> ask for the email, we send a reset link.
 *  2. Opened from the email (email + code in the link) -> choose a new password.
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const code = params.get('code') || '';
  const linkEmail = params.get('email') || '';
  const [email, setEmail] = useState(linkEmail);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const ask = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await requestPasswordReset(email.trim());
      setDone(res.message);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const change = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Please choose a password of at least 8 characters.');
    if (password !== password2) return setError('The two passwords are not the same.');
    setBusy(true);
    try {
      const res = await resetPassword({ email: linkEmail, code, password });
      setDone(res.message);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const box = { background: 'var(--bg-card-tint)', padding: '2rem', borderRadius: '12px', width: '100%', maxWidth: '420px', border: '1px solid var(--border-light)' };
  return (
    <div className="section" style={{ minHeight: 'calc(100vh - 80px)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: '120px' }}>
      <div style={box}>
        <h1 style={{ color: 'var(--text-slate-dark)', fontSize: '1.6rem', marginBottom: '1rem', textAlign: 'center' }}>
          {code ? 'Choose a new password' : 'Forgot your password?'}
        </h1>
        {error && <div role="alert" style={{ color: '#B42318', background: '#FEF3F2', padding: '0.8rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.92rem' }}>{error}</div>}
        {done ? (
          <div role="status">
            <p style={{ color: 'var(--text-slate-dark)', lineHeight: 1.5 }}>{done}</p>
            <Link to="/login" className="btn btn-coral" style={{ width: '100%', marginTop: '1rem', justifyContent: 'center' }}>Go to login</Link>
          </div>
        ) : code ? (
          <form onSubmit={change} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <label style={{ fontWeight: 600 }}>New password
              <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} className="form-input-field" style={{ marginTop: '0.35rem' }} />
            </label>
            <label style={{ fontWeight: 600 }}>Type it again
              <input type="password" autoComplete="new-password" required minLength={8} value={password2} onChange={e => setPassword2(e.target.value)} className="form-input-field" style={{ marginTop: '0.35rem' }} />
            </label>
            <button type="submit" className="btn btn-coral" disabled={busy} style={{ width: '100%' }}>{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        ) : (
          <form onSubmit={ask} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ margin: 0, color: 'var(--text-slate-muted)' }}>Enter the email of your account. We'll send you a link to choose a new password.</p>
            <label style={{ fontWeight: 600 }}>Email
              <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="form-input-field" style={{ marginTop: '0.35rem' }} />
            </label>
            <button type="submit" className="btn btn-coral" disabled={busy} style={{ width: '100%' }}>{busy ? 'Sending…' : 'Send reset link'}</button>
            <Link to="/login" style={{ textAlign: 'center', color: 'var(--accent-teal)', fontWeight: 600 }}>Back to login</Link>
          </form>
        )}
      </div>
    </div>
  );
}
