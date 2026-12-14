import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminLogin } from '../../services/api';
import { useAdminAuth } from '../../context/AdminAuthContext';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { login } = useAdminAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await adminLogin(form);
      login(res.token, res.admin);
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page admin-sky">
      <div className="as-login-side" aria-hidden="true">
        <img src="/assets/images/sai_logo_transparent.png" alt="" className="as-login-side-logo" />
        <h2>Run Sai from one place</h2>
        <ul>
          <li><i className="fa-solid fa-check"></i> Pickup bookings and shipments</li>
          <li><i className="fa-solid fa-check"></i> Drivers, dispatch and tracking</li>
          <li><i className="fa-solid fa-check"></i> Prices, website and customers</li>
        </ul>
      </div>

      <div className="as-login-main">
        <div className="admin-login-card">
          <div className="admin-login-header">
            <div className="admin-login-logo">
              <img src="/assets/images/sai_logo_transparent.png" alt="Sai International Couriers & Cargo" />
            </div>
            <h1>Sign in to Admin</h1>
            <p>Sai International Couriers &amp; Cargo</p>
          </div>

          <form onSubmit={handleSubmit} className="admin-login-form" noValidate>
            <div className="admin-form-group">
              <label htmlFor="admin-email">Email</label>
              <input
                id="admin-email"
                type="email"
                placeholder="you@saiinternational.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                autoComplete="email"
                autoFocus
              />
            </div>

            <div className="admin-form-group">
              <label htmlFor="admin-password">Password</label>
              <div className="admin-pass-input">
                <input
                  id="admin-password"
                  type={showPass ? 'text' : 'password'}
                  placeholder="Your password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPass(p => !p)} className="admin-pass-toggle" aria-label={showPass ? 'Hide password' : 'Show password'}>
                  <i className={`fa-regular fa-eye${showPass ? '-slash' : ''}`}></i>
                </button>
              </div>
            </div>

            {error && (
              <div className="admin-error-msg" role="alert">
                <i className="fa-solid fa-circle-exclamation"></i> {error}
              </div>
            )}

            <button type="submit" className="admin-login-btn" disabled={loading || !form.email || !form.password}>
              {loading ? <><i className="fa-solid fa-circle-notch fa-spin"></i> Signing in…</> : 'Sign in'}
            </button>
          </form>

          <p className="admin-login-footer-note">
            Forgot your password? Ask the super admin to reset it.
          </p>
        </div>
      </div>
    </div>
  );
}
