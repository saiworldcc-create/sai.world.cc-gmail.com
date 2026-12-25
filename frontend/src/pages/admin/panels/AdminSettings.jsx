import { useState, useEffect } from 'react';
import { changeAdminPassword, getAdminSettings, updateAdminSetting, getEmailStatus, sendTestEmail } from '../../../services/api';
import { useAdminAuth } from '../../../context/AdminAuthContext';

export default function AdminSettings() {
  const { admin } = useAdminAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [profitMargin, setProfitMargin] = useState(15);
  const [savingMargin, setSavingMargin] = useState(false);
  const [marginMsg, setMarginMsg] = useState('');

  const isSuper = admin?.role === 'super-admin';

  // Email: is it working on this server?
  const [email, setEmail] = useState(null); // { ok, message, from }
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { ok, text }
  useEffect(() => {
    if (!isSuper) return;
    getEmailStatus().then(r => setEmail(r.data)).catch(err => setEmail({ ok: false, message: err.message }));
  }, [isSuper]);
  const runEmailTest = async () => {
    setTesting(true); setTestResult(null);
    try { const r = await sendTestEmail(); setTestResult({ ok: true, text: r.message }); }
    catch (err) { setTestResult({ ok: false, text: err.message }); }
    finally { setTesting(false); }
  };

  useEffect(() => {
    if (!isSuper) return;
    getAdminSettings().then(res => {
      const pm = res.settings?.find(s => s.key === 'profitMargin');
      if (pm) setProfitMargin(pm.value);
    }).catch(err => console.error('Failed to load settings:', err));
  }, [isSuper]);

  const handleSaveMargin = async () => {
    setSavingMargin(true);
    setMarginMsg('');
    try {
      await updateAdminSetting({ key: 'profitMargin', value: parseFloat(profitMargin) });
      setMarginMsg('✅ Profit margin updated successfully!');
    } catch (err) {
      setMarginMsg(`❌ ${err.message || 'Failed to update margin.'}`);
    } finally {
      setSavingMargin(false);
      setTimeout(() => setMarginMsg(''), 3000);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      setMsg('❌ New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await changeAdminPassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setMsg('✅ Password changed successfully!');
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setMsg(`❌ ${err.message}`);
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(''), 5000);
    }
  };

  return (
    <div className="admin-panel-content">
      <h2 className="admin-editor-title">Settings</h2>

      {/* Profile Info */}
      <div className="admin-settings-card">
        <h4><i className="fa-solid fa-user-circle"></i> Admin Profile</h4>
        <div className="admin-profile-row">
          <div className="admin-profile-avatar">{admin?.name?.[0] || 'A'}</div>
          <div>
            <div className="admin-profile-name">{admin?.name}</div>
            <div className="admin-profile-email">{admin?.email}</div>
            <span className="as-pill as-pill-blue" style={{ marginTop: 6 }}>{{ 'super-admin': 'Super admin', 'branch-manager': 'Branch manager', 'customs-officer': 'Customs officer', 'delivery-agent': 'Delivery agent' }[admin?.role] || admin?.role}</span>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="admin-settings-card">
        <h4><i className="fa-solid fa-key"></i> Change Password</h4>
        {msg && <div className={`admin-save-msg ${msg.startsWith('✅') ? 'success' : 'error'}`} style={{ marginBottom: '1rem' }}>{msg}</div>}
        <form onSubmit={handleSubmit}>
          {[
            { id: 'currentPassword', label: 'Current Password', key: 'currentPassword' },
            { id: 'newPassword', label: 'New Password', key: 'newPassword' },
            { id: 'confirmPassword', label: 'Confirm New Password', key: 'confirmPassword' },
          ].map(field => (
            <div key={field.id} className="admin-field">
              <label className="admin-field-label">{field.label}</label>
              <input
                type="password"
                id={field.id}
                className="admin-field-input"
                value={form[field.key]}
                onChange={e => setForm({ ...form, [field.key]: e.target.value })}
                required
                minLength={6}
              />
            </div>
          ))}
          <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
            {saving ? <><i className="fa-solid fa-circle-notch fa-spin"></i> Saving…</> : <><i className="fa-solid fa-floppy-disk"></i> Update Password</>}
          </button>
        </form>
      </div>

      {/* Global Application Settings (super admin only) */}
      {isSuper && <div className="admin-settings-card">
        <h4><i className="fa-solid fa-sliders"></i> System Pricing Settings</h4>
        {marginMsg && <div className={`admin-save-msg ${marginMsg.startsWith('✅') ? 'success' : 'error'}`} style={{ marginBottom: '1rem' }}>{marginMsg}</div>}
        <div className="admin-field">
          <label className="admin-field-label">Global Profit Margin (%)</label>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <input
              type="number"
              className="admin-field-input"
              value={profitMargin ?? ''}
              onChange={e => setProfitMargin(e.target.value)}
              min="0"
              max="100"
              step="0.5"
              style={{ maxWidth: '200px' }}
            />
            <button onClick={handleSaveMargin} className="admin-btn admin-btn-primary" disabled={savingMargin}>
              {savingMargin ? 'Saving...' : 'Save Margin'}
            </button>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '0.5rem' }}>
            This percentage is added to the base rate of every international service (0–100%).
          </p>
        </div>
      </div>}

      {isSuper && <div className="admin-settings-card">
        <h4><i className="fa-solid fa-envelope"></i> Customer emails</h4>
        <p style={{ margin: '0 0 0.75rem', fontWeight: 600, color: !email ? '#64748B' : email.ok ? '#166534' : '#B42318' }} role="status">
          {!email ? 'Checking…' : email.ok ? `Working. Sent from ${email.from}` : `Not working. ${email.message}`}
        </p>
        <p style={{ fontSize: '0.85rem', color: '#475569', margin: '0 0 0.75rem' }}>
          Used for booking confirmations, password resets and new booking alerts. The test goes to your own login email.
        </p>
        <button type="button" onClick={runEmailTest} className="admin-btn admin-btn-primary" disabled={testing || !email?.ok}>{testing ? 'Sending…' : 'Send me a test email'}</button>
        {testResult && <div className={`admin-save-msg ${testResult.ok ? 'success' : 'error'}`} style={{ marginTop: '0.75rem' }} role="status">{testResult.text}</div>}
      </div>}

      {/* Business & Support Details */}
      <div className="admin-settings-card">
        <h4><i className="fa-solid fa-building-circle-check"></i> Business & Support Details</h4>
        <div className="admin-info-table">
          <div><span>Primary Helpline</span><strong>+91 90599 49365</strong></div>
          <div><span>WhatsApp Support</span><strong>+91 90599 49365</strong></div>
          <div><span>Official Email</span><strong>saiinternationalcouriers83@gmail.com</strong></div>
        </div>
      </div>
    </div>
  );
}
