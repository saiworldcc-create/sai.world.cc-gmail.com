import React, { useEffect, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import {
  AlertCircle, Eye, EyeOff, LogOut, Package, Phone, MessageCircle, Search, Check, ChevronRight,
  ChevronDown, Pencil, Plus, MapPin, Trash2,
} from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { getMyBookings, updateMyProfile, addMyAddress, deleteMyAddress } from '../../services/api';
import { SAI_SERVICES } from './serviceQuote';

const HOTLINE = '+919059949365';
const WHATSAPP = 'https://wa.me/919059949365?text=Hello%20Sai%20International%20Couriers';
const googleEnabled = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

const statusTone = (status = '') => {
  const s = status.toLowerCase();
  if (s.includes('delivered')) return 'done';
  if (s.includes('cancel')) return 'off';
  if (s.includes('transit') || s.includes('picked') || s.includes('out for')) return 'moving';
  return 'waiting';
};

/**
 * Account tab of the customer app.
 * Signed out: sign in / create account (email or Google) + book/track without an account.
 * Signed in: real profile and the customer's own bookings from the server.
 */
export default function AccountTab({ onBook, onTrack, onUseAddress }) {
  const { user, isAuth, login, register, loginWithGoogle, logout, updateUser } = useUser();

  // ---------- Signed out ----------
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const switchMode = (m) => { setMode(m); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = mode === 'login'
        ? await login(form.email.trim(), form.password)
        : await register(form.name.trim(), form.email.trim(), form.password, form.phone.trim());
      if (!res.success) setError(res.message || (mode === 'login' ? 'Wrong email or password.' : 'Could not create your account.'));
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = async (cred) => {
    setError('');
    const res = await loginWithGoogle(cred.credential);
    if (!res.success) setError(res.message || 'Google sign-in failed.');
  };

  // ---------- Signed in ----------
  const [bookings, setBookings] = useState({ loading: false, error: '', list: [] });
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (!isAuth) return;
    let cancelled = false;
    setBookings(b => ({ ...b, loading: true, error: '' }));
    getMyBookings()
      .then(res => { if (!cancelled) setBookings({ loading: false, error: '', list: Array.isArray(res?.data) ? res.data : [] }); })
      .catch(() => { if (!cancelled) setBookings({ loading: false, error: 'Could not load your parcels. Try again in a moment.', list: [] }); });
    return () => { cancelled = true; };
  }, [isAuth]);

  // Profile editing
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const startEdit = () => { setProfile({ name: user?.name || '', phone: user?.phone || '' }); setProfileMsg({ type: '', text: '' }); setEditing(true); };
  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateMyProfile({ name: profile.name.trim(), phone: profile.phone.trim() });
      updateUser(res.user);
      setEditing(false);
      setProfileMsg({ type: 'ok', text: 'Your details are saved.' });
    } catch (err) {
      setProfileMsg({ type: 'err', text: err.message || 'Could not save your details.' });
    } finally {
      setBusy(false);
    }
  };

  // Saved addresses
  const [addingAddress, setAddingAddress] = useState(false);
  const [addr, setAddr] = useState({ label: 'Home', address: '', city: '', postalCode: '' });
  const [addrError, setAddrError] = useState('');
  const saveAddress = async (e) => {
    e.preventDefault();
    setAddrError('');
    setBusy(true);
    try {
      const res = await addMyAddress(addr);
      updateUser(res.user);
      setAddingAddress(false);
      setAddr({ label: 'Home', address: '', city: '', postalCode: '' });
    } catch (err) {
      setAddrError(err.message || 'Could not save the address.');
    } finally {
      setBusy(false);
    }
  };
  const removeAddress = async (id) => {
    if (!window.confirm('Remove this address?')) return;
    try {
      const res = await deleteMyAddress(id);
      updateUser(res.user);
    } catch (err) {
      alert(err.message || 'Could not remove the address.');
    }
  };

  if (isAuth && user) {
    const initials = (user.name || user.email || '?').split(/[\s@]/).filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const addresses = user.savedAddresses || [];
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

    return (
      <div className="acc">
        {/* Personal details */}
        <section className="acc-card" aria-labelledby="acc-me-title">
          <div className="acc-card-head">
            <h3 id="acc-me-title">My details</h3>
            {!editing && <button type="button" className="acc-link" onClick={startEdit}><Pencil size={14} /> Edit</button>}
          </div>
          {editing ? (
            <form className="acc-form" onSubmit={saveProfile}>
              <label className="acc-field" htmlFor="acc-edit-name"><span>Full name</span>
                <input id="acc-edit-name" type="text" autoComplete="name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} required />
              </label>
              <label className="acc-field" htmlFor="acc-edit-phone"><span>Mobile / WhatsApp</span>
                <input id="acc-edit-phone" type="tel" inputMode="tel" autoComplete="tel" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} />
              </label>
              <p className="acc-note">Email can't be changed here because you sign in with it.</p>
              {profileMsg.type === 'err' && <p className="acc-error" role="alert"><AlertCircle size={16} /><span>{profileMsg.text}</span></p>}
              <div className="acc-row-btns">
                <button type="button" className="acc-btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
                <button type="submit" className="acc-btn-primary" disabled={busy || !profile.name.trim()}>{busy ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          ) : (
            <div className="acc-me">
              <div className="acc-avatar" aria-hidden="true">{initials}</div>
              <dl className="acc-dl">
                <div><dt>Name</dt><dd>{user.name || '—'}</dd></div>
                <div><dt>Mobile</dt><dd>{user.phone || <button type="button" className="acc-link" onClick={startEdit}>Add mobile number</button>}</dd></div>
                <div><dt>Email</dt><dd>{user.email || '—'}</dd></div>
              </dl>
            </div>
          )}
          {profileMsg.type === 'ok' && !editing && <p className="acc-ok" role="status"><Check size={16} /> {profileMsg.text}</p>}
        </section>

        {/* Saved addresses */}
        <section className="acc-card" aria-labelledby="acc-addr-title">
          <div className="acc-card-head">
            <h3 id="acc-addr-title">Saved addresses</h3>
            {!addingAddress && addresses.length < 5 && (
              <button type="button" className="acc-link" onClick={() => { setAddrError(''); setAddingAddress(true); }}><Plus size={14} /> Add</button>
            )}
          </div>

          {addresses.length === 0 && !addingAddress && (
            <p className="acc-note">Save your pickup address so you don't have to type it every time.</p>
          )}

          {addresses.length > 0 && (
            <ul className="acc-addresses">
              {addresses.map(a => (
                <li key={a._id}>
                  <MapPin size={18} className="acc-addr-icon" aria-hidden="true" />
                  <div className="acc-addr-text">
                    <strong>{a.label || 'Address'}</strong>
                    <span>{[a.address, a.city, a.postalCode].filter(Boolean).join(', ')}</span>
                    <div className="acc-addr-actions">
                      <button type="button" className="acc-link" onClick={() => onUseAddress(a)}>Use for pickup <ChevronRight size={14} /></button>
                      <button type="button" className="acc-link is-danger" onClick={() => removeAddress(a._id)} aria-label={`Remove ${a.label} address`}><Trash2 size={14} /> Remove</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {addingAddress && (
            <form className="acc-form acc-addr-form" onSubmit={saveAddress}>
              <div className="sky-seg acc-seg3" role="radiogroup" aria-label="Address label">
                {['Home', 'Office', 'Other'].map(l => (
                  <button key={l} type="button" role="radio" aria-checked={addr.label === l} className={addr.label === l ? 'is-on' : ''} onClick={() => setAddr(x => ({ ...x, label: l }))}>{l}</button>
                ))}
              </div>
              <label className="acc-field" htmlFor="acc-addr-line"><span>Address</span>
                <input id="acc-addr-line" type="text" autoComplete="street-address" placeholder="House no, street, area, landmark" value={addr.address} onChange={e => setAddr(x => ({ ...x, address: e.target.value }))} required />
              </label>
              <div className="acc-two">
                <label className="acc-field" htmlFor="acc-addr-city"><span>City</span>
                  <input id="acc-addr-city" type="text" autoComplete="address-level2" value={addr.city} onChange={e => setAddr(x => ({ ...x, city: e.target.value }))} />
                </label>
                <label className="acc-field" htmlFor="acc-addr-pin"><span>PIN code</span>
                  <input id="acc-addr-pin" type="text" inputMode="numeric" maxLength={6} autoComplete="postal-code" value={addr.postalCode} onChange={e => setAddr(x => ({ ...x, postalCode: e.target.value.replace(/\D/g, '') }))} required />
                </label>
              </div>
              {addrError && <p className="acc-error" role="alert"><AlertCircle size={16} /><span>{addrError}</span></p>}
              <div className="acc-row-btns">
                <button type="button" className="acc-btn-ghost" onClick={() => setAddingAddress(false)}>Cancel</button>
                <button type="submit" className="acc-btn-primary" disabled={busy || !addr.address.trim() || addr.postalCode.length !== 6}>{busy ? 'Saving…' : 'Save address'}</button>
              </div>
            </form>
          )}
        </section>

        {/* Booking history */}
        <section className="acc-card" aria-labelledby="acc-parcels-title">
          <div className="acc-card-head">
            <h3 id="acc-parcels-title">Booking history</h3>
            {bookings.list.length > 0 && <span className="acc-count">{bookings.list.length}</span>}
          </div>

          {bookings.loading ? (
            <div className="acc-skeleton" aria-busy="true"><div /><div /></div>
          ) : bookings.error ? (
            <p className="acc-error"><AlertCircle size={16} /><span>{bookings.error}</span></p>
          ) : bookings.list.length === 0 ? (
            <div className="acc-empty">
              <Package size={28} strokeWidth={1.6} />
              <p>No bookings yet. They will show up here.</p>
              <button type="button" className="acc-btn-primary" onClick={onBook}>Book a pickup</button>
            </div>
          ) : (
            <ul className="acc-parcels">
              {bookings.list.map(b => {
                const id = b._id || b.awb;
                const open = openId === id;
                const dest = b.destCountry === 'India' && b.receiverPin ? `India · ${b.receiverPin}` : b.destCountry || 'Destination';
                return (
                  <li key={id} className={open ? 'is-open' : ''}>
                    <button type="button" className="acc-parcel-row" aria-expanded={open} onClick={() => setOpenId(open ? null : id)}>
                      <div className="acc-parcel-main">
                        <strong>{dest}</strong>
                        <span>{[b.receiverName, fmtDate(b.createdAt)].filter(Boolean).join(' · ')}</span>
                      </div>
                      <div className="acc-parcel-side">
                        <span className={`acc-status is-${statusTone(b.status)}`}>{b.status || 'Pending'}</span>
                        <ChevronDown size={16} className="acc-chev" aria-hidden="true" />
                      </div>
                    </button>
                    {open && (
                      <div className="acc-parcel-detail">
                        <dl className="acc-dl">
                          <div><dt>AWB</dt><dd className="acc-awb">{b.awb || '—'}</dd></div>
                          {SAI_SERVICES[b.serviceBrand] && <div><dt>Service</dt><dd>{SAI_SERVICES[b.serviceBrand].name}</dd></div>}
                          <div><dt>Receiver</dt><dd>{[b.receiverName, b.receiverPhone].filter(Boolean).join(' · ') || '—'}</dd></div>
                          {b.receiverAddress && <div><dt>Deliver to</dt><dd>{b.receiverAddress}</dd></div>}
                          {b.senderAddress && <div><dt>Pickup from</dt><dd>{b.senderAddress}</dd></div>}
                          {b.pickupDate && <div><dt>Pickup</dt><dd>{[b.pickupDate, b.pickupTimeSlot].filter(Boolean).join(' · ')}</dd></div>}
                          {b.itemCategory && <div><dt>Parcel</dt><dd>{b.itemCategory}</dd></div>}
                          {b.pickupDetails?.amount ? (
                            <div>
                              <dt>{(b.paymentStatus === 'Paid' || ['cash', 'upi'].includes(b.pickupDetails.paymentMethod)) ? 'Paid' : 'To pay'}</dt>
                              <dd>₹{Number(b.pickupDetails.amount).toLocaleString('en-IN')}{b.pickupDetails.chargeableWeight ? ` · ${b.pickupDetails.chargeableWeight} kg` : ''}</dd>
                            </div>
                          ) : b.quotedPrice ? (
                            <div><dt>Quoted</dt><dd>₹{Number(b.quotedPrice).toLocaleString('en-IN')} <span className="acc-muted">(final price set at pickup)</span></dd></div>
                          ) : null}
                        </dl>
                        {b.awb && (
                          <button type="button" className="acc-btn-ghost acc-track-btn" onClick={() => onTrack(b.awb)}>
                            <Search size={16} /><span>Track this parcel</span>
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="acc-card acc-help">
          <div>
            <strong>Need help?</strong>
            <span>Call or WhatsApp us, 7 days a week</span>
          </div>
          <div className="acc-help-btns">
            <a href={`tel:${HOTLINE}`} className="acc-btn-ghost"><Phone size={16} /><span>Call</span></a>
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="acc-btn-ghost is-wa"><MessageCircle size={16} /><span>WhatsApp</span></a>
          </div>
        </section>

        <button type="button" className="acc-signout" onClick={() => logout(null)}>
          <LogOut size={16} /><span>Sign out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="acc">
      <section className="acc-card acc-auth" aria-labelledby="acc-auth-title">
        <h2 id="acc-auth-title">{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
        <p className="acc-sub">{mode === 'login' ? 'Welcome back. Sign in to see your parcels.' : 'Takes less than a minute.'}</p>

        <div className="sky-seg" role="tablist" aria-label="Sign in or create account">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-on' : ''} onClick={() => switchMode('login')}>Sign in</button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-on' : ''} onClick={() => switchMode('register')}>Create account</button>
        </div>

        {googleEnabled && (
          <>
            <div className="acc-google">
              <GoogleLogin
                onSuccess={onGoogle}
                onError={() => setError('Google sign-in failed.')}
                text={mode === 'login' ? 'continue_with' : 'signup_with'}
                shape="pill"
                width="320"
              />
            </div>
            <div className="acc-or"><span>or use email</span></div>
          </>
        )}

        {error && <p className="acc-error" role="alert"><AlertCircle size={16} /><span>{error}</span></p>}

        <form className="acc-form" onSubmit={submit} noValidate>
          {mode === 'register' && (
            <>
              <label className="acc-field" htmlFor="acc-name"><span>Full name</span>
                <input id="acc-name" type="text" autoComplete="name" value={form.name} onChange={set('name')} required />
              </label>
              <label className="acc-field" htmlFor="acc-phone"><span>Mobile / WhatsApp</span>
                <input id="acc-phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="+91" value={form.phone} onChange={set('phone')} required />
              </label>
            </>
          )}
          <label className="acc-field" htmlFor="acc-email"><span>Email</span>
            <input id="acc-email" type="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={form.email} onChange={set('email')} required />
          </label>
          <label className="acc-field" htmlFor="acc-password"><span>Password</span>
            <div className="acc-pass">
              <input
                id="acc-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'register' ? 'At least 8 characters' : ''}
                value={form.password}
                onChange={set('password')}
                required
              />
              <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            className="acc-btn-primary"
            disabled={busy || !form.email || !form.password || (mode === 'register' && (!form.name || !form.phone))}
          >
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {mode === 'login' && (
          <p className="acc-forgot">Forgot your password? <a href="/reset-password">Reset it by email</a>, or <a href={WHATSAPP} target="_blank" rel="noopener noreferrer">WhatsApp us</a>.</p>
        )}
      </section>

      <section className="acc-card" aria-labelledby="acc-why-title">
        <h3 id="acc-why-title" className="acc-h3">With an account you can</h3>
        <ul className="acc-why">
          <li><Check size={16} /><span>See all your parcels and their status in one place</span></li>
          <li><Check size={16} /><span>Book faster — your name and phone are filled in</span></li>
        </ul>
      </section>

      <section className="acc-guest">
        <p>No account needed to send or track</p>
        <div className="acc-guest-btns">
          <button type="button" className="acc-btn-ghost" onClick={onBook}><Package size={16} /><span>Book a pickup</span></button>
          <button type="button" className="acc-btn-ghost" onClick={() => onTrack('')}><Search size={16} /><span>Track a parcel</span></button>
        </div>
      </section>
    </div>
  );
}
