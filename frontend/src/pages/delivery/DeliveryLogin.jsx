import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, ArrowRight, AlertCircle, Phone } from 'lucide-react';
import { useUser } from '../../context/UserContext';
import '../../styles/customer-sky-theme.css';
import '../../styles/delivery-sky.css';

/**
 * Delivery partner sign-in.
 * No demo credentials or "one-tap" logins: drivers sign in with their own account only.
 */
export default function DeliveryLogin() {
  const { user, login, loading } = useUser();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user && user.role === 'delivery_partner') navigate('/delivery');
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await login(email.trim(), password);
      if (!res.success) {
        setError(res.message || 'Wrong email or password.');
        return;
      }
      if (res.user && res.user.role !== 'delivery_partner') {
        setError('This account is not a delivery partner account.');
        return;
      }
      navigate('/delivery');
    } catch (err) {
      setError(err.message || 'Wrong email or password.');
    }
  };

  return (
    <div className="apple-app-shell theme-sky dlv-app">
      <main className="dlv-login">
        <div className="dlv-login-brand">
          <img src="/assets/images/sai_logo_transparent.png" alt="Sai International" />
          <div>
            <strong>Sai Delivery</strong>
            <span>For Sai delivery partners</span>
          </div>
        </div>

        <section className="dlv-card dlv-login-card" aria-labelledby="dlv-login-title">
          <h1 id="dlv-login-title">Sign in</h1>
          <p className="dlv-muted">See your pickups and deliveries for today.</p>

          {error && (
            <div className="dlv-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="dlv-form" noValidate>
            <label className="dlv-field" htmlFor="dlv-email">
              <span>Email</span>
              <div className="dlv-input">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="dlv-email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="dlv-field" htmlFor="dlv-password">
              <span>Password</span>
              <div className="dlv-input">
                <Lock size={18} aria-hidden="true" />
                <input
                  id="dlv-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="dlv-icon-btn"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            <button type="submit" className="dlv-btn-primary" disabled={loading || !email || !password}>
              {loading ? 'Signing in…' : (<><span>Sign in</span><ArrowRight size={18} /></>)}
            </button>
          </form>

          <p className="dlv-muted dlv-small">Forgot your password? Call dispatch to reset it.</p>
        </section>

        <a href="tel:+919059949365" className="dlv-dispatch-link">
          <Phone size={16} />
          <span>Dispatch: +91 90599 49365</span>
        </a>
      </main>
    </div>
  );
}
