import React, { useEffect, useMemo, useState } from 'react';
import api from '../../../services/api';
import { useAdminAuth } from '../../../context/AdminAuthContext';

/**
 * Domestic (within India) prices — super admin only.
 * For each Sai domestic service and zone the super admin sets:
 *   first 500 g price, each extra 500 g price, delivery days. Prices exclude GST.
 */
export default function DomesticPriceManager() {
  const { admin } = useAdminAuth();
  const isSuper = admin?.role === 'super-admin';

  const [config, setConfig] = useState(null);
  const [saved, setSaved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Preview calculator
  const [pv, setPv] = useState({ toPin: '110001', weight: 2 });

  useEffect(() => {
    if (!isSuper) { setLoading(false); return; }
    (async () => {
      try {
        const res = await api.get('/admin/rates/domestic');
        setConfig(res);
        setSaved(JSON.stringify(res.rates));
      } catch (err) {
        setMessage({ type: 'error', text: err.message || 'Could not load domestic prices.' });
      } finally {
        setLoading(false);
      }
    })();
  }, [isSuper]);

  const dirty = config && saved !== JSON.stringify(config.rates);

  const setZoneField = (serviceId, zoneId, field, value) => {
    setConfig(c => ({
      ...c,
      rates: {
        ...c.rates,
        [serviceId]: {
          ...c.rates[serviceId],
          zones: { ...c.rates[serviceId].zones, [zoneId]: { ...c.rates[serviceId].zones[zoneId], [field]: value } }
        }
      }
    }));
  };
  const setEnabled = (serviceId, enabled) => {
    setConfig(c => ({ ...c, rates: { ...c.rates, [serviceId]: { ...c.rates[serviceId], enabled } } }));
  };

  const save = async () => {
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await api.put('/admin/rates/domestic', { rates: config.rates });
      setConfig(c => ({ ...c, ...res }));
      setSaved(JSON.stringify(res.rates));
      setMessage({ type: 'success', text: 'Domestic prices saved. Customers see them right away.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Could not save.' });
    } finally {
      setSaving(false);
    }
  };

  // Live example so the admin can sanity-check what a customer will pay (pickup from Kadapa 516001).
  const preview = useMemo(() => {
    if (!config || !/^[1-9][0-9]{5}$/.test(pv.toPin)) return null;
    const from = '516001', to = pv.toPin;
    const zoneId = from.slice(0, 3) === to.slice(0, 3) ? 'local'
      : from.slice(0, 2) === to.slice(0, 2) ? 'state'
      : (['78', '79', '18', '19'].includes(to.slice(0, 2)) || to.startsWith('744')) ? 'special'
      : (config.metroPrefixes || []).includes(to.slice(0, 3)) ? 'metro' : 'national';
    const cw = Math.ceil(Math.max(Number(pv.weight) || 0, 0.5) * 2) / 2;
    const steps = Math.max(0, Math.ceil((cw - 0.5) / 0.5));
    const rows = config.services.map(s => {
      const r = config.rates[s.id].zones[zoneId];
      const price = Math.round((Number(r.first) || 0) + steps * (Number(r.extra) || 0));
      return { name: s.name, on: config.rates[s.id].enabled && Number(r.first) > 0, price, gst: Math.round(price * 1.18), days: r.days };
    });
    return { zone: config.zones.find(z => z.id === zoneId)?.name, cw, rows };
  }, [config, pv]);

  if (!isSuper) {
    return (
      <div className="admin-panel-content">
        <div className="admin-welcome-banner"><div><h2>Domestic prices</h2><p>Only the super admin can view and change domestic prices.</p></div></div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="admin-panel-content">
        <div className="admin-welcome-banner"><div><h2>Domestic prices</h2><p>Loading…</p></div></div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="admin-panel-content">
        <div className="admin-welcome-banner"><div><h2>Domestic prices</h2></div></div>
        {message.text && <div className="admin-alert error">{message.text}</div>}
      </div>
    );
  }

  return (
    <div className="admin-panel-content dom-prices">
      <div className="admin-welcome-banner dom-head">
        <div>
          <h2>Domestic prices</h2>
          <p>Set what customers pay to send within India. Enter prices <strong>without GST</strong> — 18% GST is added for the customer.</p>
          {config.updatedAt && (
            <p className="dom-updated">Last saved {new Date(config.updatedAt).toLocaleString('en-IN')}{config.updatedBy ? ` by ${config.updatedBy}` : ''}</p>
          )}
        </div>
        <button type="button" className="admin-btn admin-btn-primary" onClick={save} disabled={!dirty || saving}>
          {saving ? 'Saving…' : dirty ? 'Save prices' : 'Saved'}
        </button>
      </div>

      {message.text && <div className={`admin-alert ${message.type}`} role="status">{message.text}</div>}

      {config.services.map(service => {
        const svc = config.rates[service.id];
        return (
          <section key={service.id} className={`dom-card${svc.enabled ? '' : ' is-off'}`}>
            <header className="dom-card-head">
              <h3>{service.name}</h3>
              <label className="dom-switch">
                <input type="checkbox" checked={svc.enabled} onChange={e => setEnabled(service.id, e.target.checked)} />
                <span>{svc.enabled ? 'Shown to customers' : 'Hidden from customers'}</span>
              </label>
            </header>

            <div className="dom-table-wrap">
              <table className="dom-table">
                <thead>
                  <tr>
                    <th scope="col">Zone</th>
                    <th scope="col">First 500 g (₹)</th>
                    <th scope="col">Each extra 500 g (₹)</th>
                    <th scope="col">Delivery days</th>
                  </tr>
                </thead>
                <tbody>
                  {config.zones.map(zone => {
                    const r = svc.zones[zone.id];
                    return (
                      <tr key={zone.id}>
                        <th scope="row">{zone.name}</th>
                        <td><input type="number" min="0" step="1" inputMode="numeric" aria-label={`${service.name} ${zone.name} first 500 g price`} value={r.first} onChange={e => setZoneField(service.id, zone.id, 'first', e.target.value)} /></td>
                        <td><input type="number" min="0" step="1" inputMode="numeric" aria-label={`${service.name} ${zone.name} extra 500 g price`} value={r.extra} onChange={e => setZoneField(service.id, zone.id, 'extra', e.target.value)} /></td>
                        <td><input type="text" placeholder="e.g. 2-3" maxLength={5} aria-label={`${service.name} ${zone.name} delivery days`} value={r.days} onChange={e => setZoneField(service.id, zone.id, 'days', e.target.value)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="dom-hint">A zone with first-500 g price 0 is not offered for this service.</p>
          </section>
        );
      })}

      <section className="dom-card">
        <header className="dom-card-head"><h3>Check what a customer pays</h3></header>
        <div className="dom-preview-inputs">
          <label>Pickup PIN<input type="text" value="516001 (Kadapa)" disabled /></label>
          <label>Delivery PIN<input type="text" inputMode="numeric" maxLength={6} value={pv.toPin} onChange={e => setPv(p => ({ ...p, toPin: e.target.value.replace(/\D/g, '') }))} /></label>
          <label>Weight (kg)<input type="number" min="0.5" step="0.5" value={pv.weight} onChange={e => setPv(p => ({ ...p, weight: e.target.value }))} /></label>
        </div>
        {preview ? (
          <div className="dom-preview-out">
            <p>Zone: <strong>{preview.zone}</strong> · Charged weight: <strong>{preview.cw} kg</strong></p>
            <ul>
              {preview.rows.map(r => (
                <li key={r.name}>
                  <span>{r.name}</span>
                  {r.on ? <strong>₹{r.gst.toLocaleString('en-IN')} incl. GST{r.days ? ` · ${r.days} days` : ''}</strong> : <em>Not offered</em>}
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="dom-hint">Enter a 6-digit delivery PIN.</p>}
        <p className="dom-hint">Zones come from PIN codes: same first 3 digits = Within city; same first 2 = Within state; 78/79 (North-East), 18/19 (J&amp;K, Ladakh), 744 (Andaman) = North-East, J&amp;K &amp; islands; Delhi, Mumbai, Kolkata, Chennai, Bengaluru, Hyderabad, Pune, Ahmedabad = Metro cities; everything else = Rest of India.</p>
      </section>
    </div>
  );
}
