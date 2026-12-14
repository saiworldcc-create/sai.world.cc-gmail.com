import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api, { getDeliveryPartners } from '../../../services/api';

const EMPTY = { registrationNumber: '', vehicleType: 'Bike', status: 'Active', odometer: 0, insuranceExpiry: '', driverId: '' };
const input = { width: '100%', padding: '0.7rem', border: '1px solid #CBD5E1', borderRadius: '8px', font: 'inherit' };
const label = { display: 'block', margin: '0 0 0.35rem', color: '#334155', fontSize: '0.9rem', fontWeight: 600 };
const dateOnly = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export default function AdminFleet() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null); // null = closed, {} = new, vehicle = edit
  const [form, setForm] = useState(EMPTY);
  const [notice, setNotice] = useState(null);
  const [fuel, setFuel] = useState({}); // vehicleId -> { liters, cost }
  const [job, setJob] = useState({});   // vehicleId -> maintenance text

  const { data: fleet = [], isPending, isError, error } = useQuery({
    queryKey: ['adminFleet'],
    queryFn: async () => (await api.get('/fleet')).data || [],
  });
  const { data: drivers = [] } = useQuery({
    queryKey: ['adminDrivers'],
    queryFn: async () => (await getDeliveryPartners()).data || [],
  });

  const done = (text) => { setNotice({ type: 'ok', text }); qc.invalidateQueries({ queryKey: ['adminFleet'] }); };
  const fail = (err) => setNotice({ type: 'error', text: err.message || 'Could not save.' });

  const save = useMutation({
    mutationFn: (v) => (editing && editing._id ? api.put(`/fleet/${editing._id}`, v) : api.post('/fleet', v)),
    onSuccess: () => { done(editing && editing._id ? 'Vehicle updated.' : 'Vehicle added.'); setEditing(null); },
    onError: fail,
  });
  const remove = useMutation({ mutationFn: (id) => api.delete(`/fleet/${id}`), onSuccess: () => done('Vehicle removed.'), onError: fail });
  const addFuel = useMutation({
    mutationFn: ({ id, liters, cost }) => api.post(`/fleet/${id}/fuel`, { liters: Number(liters), cost: Number(cost) }),
    onSuccess: (_, v) => { done('Fuel saved.'); setFuel(f => ({ ...f, [v.id]: {} })); }, onError: fail,
  });
  const addJob = useMutation({
    mutationFn: ({ id, title }) => api.post(`/fleet/${id}/maintenance`, { title }),
    onSuccess: (_, v) => { done('Maintenance job added.'); setJob(j => ({ ...j, [v.id]: '' })); }, onError: fail,
  });
  const resolveJob = useMutation({
    mutationFn: ({ id, mid }) => api.patch(`/fleet/${id}/maintenance/${mid}`, { resolved: true }),
    onSuccess: () => done('Marked as done.'), onError: fail,
  });

  const open = (v) => {
    setNotice(null);
    setEditing(v || {});
    setForm(v ? { ...EMPTY, ...v, insuranceExpiry: dateOnly(v.insuranceExpiry), driverId: v.driverId || '' } : EMPTY);
  };
  const driverName = (id) => drivers.find(d => d._id === id)?.name;

  if (isPending) return <div className="admin-panel-content"><p>Loading vehicles…</p></div>;

  return (
    <div className="admin-panel-content">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: '1rem', flexWrap: 'wrap' }}>
        <h2 className="admin-editor-title">Vehicles</h2>
        <button type="button" onClick={() => open(null)} className="admin-btn admin-btn-primary"><i className="fa-solid fa-plus"></i> Add vehicle</button>
      </div>

      {isError && <div className="admin-save-msg error" role="alert">Could not load vehicles: {error?.message}</div>}
      {notice && <div className={`admin-save-msg ${notice.type === 'ok' ? 'success' : 'error'}`} role="status">{notice.text}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '1.25rem' }}>
        {fleet.map(v => {
          const open_ = (v.maintenanceAlerts || []).filter(a => !a.resolved);
          const fuelTotal = (v.fuelLogs || []).reduce((t, f) => t + (Number(f.cost) || 0), 0);
          const insSoon = v.insuranceExpiry && new Date(v.insuranceExpiry) < new Date(Date.now() + 30 * 864e5);
          return (
            <section key={v._id} style={{ background: '#fff', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '1.25rem' }} aria-label={`Vehicle ${v.registrationNumber}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0F172A' }}>{v.registrationNumber}</h3>
                  <small style={{ color: '#64748B' }}>{v.vehicleType} · {driverName(v.driverId) || 'No driver'}</small>
                </div>
                <strong style={{ color: v.status === 'Active' ? '#15803D' : v.status === 'Retired' ? '#64748B' : '#C2410C' }}>{v.status}</strong>
              </div>
              <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.25rem 1rem', margin: '1rem 0', fontSize: '0.9rem' }}>
                <dt style={{ color: '#64748B' }}>Odometer</dt><dd style={{ margin: 0 }}>{Number(v.odometer || 0).toLocaleString('en-IN')} km</dd>
                <dt style={{ color: '#64748B' }}>Insurance</dt><dd style={{ margin: 0, color: insSoon ? '#B42318' : 'inherit', fontWeight: insSoon ? 700 : 400 }}>{v.insuranceExpiry ? new Date(v.insuranceExpiry).toLocaleDateString('en-IN') : 'Not set'}{insSoon ? ' (renew soon)' : ''}</dd>
                <dt style={{ color: '#64748B' }}>Fuel spent</dt><dd style={{ margin: 0 }}>₹{fuelTotal.toLocaleString('en-IN')} ({(v.fuelLogs || []).length} fills)</dd>
              </dl>

              {open_.length > 0 && (
                <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 0.75rem' }}>
                  {open_.map(a => (
                    <li key={a._id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', background: '#FFF7ED', color: '#9A3412', padding: '0.5rem 0.75rem', borderRadius: '8px', marginBottom: '0.35rem', fontSize: '0.88rem' }}>
                      <span><i className="fa-solid fa-wrench"></i> {a.title}</span>
                      <button type="button" className="admin-btn admin-btn-sm admin-btn-outline" onClick={() => resolveJob.mutate({ id: v._id, mid: a._id })}>Done</button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={e => { e.preventDefault(); addFuel.mutate({ id: v._id, ...(fuel[v._id] || {}) }); }} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
                <input aria-label="Fuel litres" type="number" min="0.1" step="0.1" required placeholder="Litres" value={fuel[v._id]?.liters || ''} onChange={e => setFuel(f => ({ ...f, [v._id]: { ...f[v._id], liters: e.target.value } }))} style={{ ...input, padding: '0.45rem' }} />
                <input aria-label="Fuel cost in rupees" type="number" min="0" required placeholder="₹ Cost" value={fuel[v._id]?.cost || ''} onChange={e => setFuel(f => ({ ...f, [v._id]: { ...f[v._id], cost: e.target.value } }))} style={{ ...input, padding: '0.45rem' }} />
                <button type="submit" className="admin-btn admin-btn-sm admin-btn-outline" disabled={addFuel.isPending}>Add fuel</button>
              </form>
              <form onSubmit={e => { e.preventDefault(); addJob.mutate({ id: v._id, title: job[v._id] }); }} style={{ display: 'flex', gap: '0.4rem' }}>
                <input aria-label="Maintenance job" required placeholder="Maintenance needed, e.g. brake pads" value={job[v._id] || ''} onChange={e => setJob(j => ({ ...j, [v._id]: e.target.value }))} style={{ ...input, padding: '0.45rem' }} />
                <button type="submit" className="admin-btn admin-btn-sm admin-btn-outline" disabled={addJob.isPending}>Add</button>
              </form>

              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                <button type="button" className="admin-btn admin-btn-sm admin-btn-primary" onClick={() => open(v)}><i className="fa-solid fa-pen"></i> Edit</button>
                <button type="button" className="admin-btn admin-btn-sm admin-btn-outline" disabled={remove.isPending}
                  onClick={() => { if (window.confirm(`Remove ${v.registrationNumber}? Its fuel and maintenance history will be deleted.`)) remove.mutate(v._id); }}>
                  <i className="fa-solid fa-trash"></i> Remove
                </button>
              </div>
            </section>
          );
        })}
        {fleet.length === 0 && !isError && <p style={{ color: '#64748B' }}>No vehicles yet. Add your first one.</p>}
      </div>

      {editing && (
        <div role="dialog" aria-modal="true" aria-labelledby="veh-title" onClick={() => setEditing(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <form onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); save.mutate(form); }}
            style={{ background: '#fff', padding: '1.5rem', borderRadius: '14px', width: '100%', maxWidth: '440px', display: 'grid', gap: '0.9rem' }}>
            <h3 id="veh-title" style={{ margin: 0 }}>{editing._id ? `Edit ${editing.registrationNumber}` : 'Add vehicle'}</h3>
            <label style={label}>Registration number
              <input required value={form.registrationNumber} onChange={e => setForm({ ...form, registrationNumber: e.target.value })} style={input} placeholder="AP 04 AB 1234" />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <label style={label}>Type
                <select value={form.vehicleType} onChange={e => setForm({ ...form, vehicleType: e.target.value })} style={input}><option>Bike</option><option>Van</option><option>Truck</option></select>
              </label>
              <label style={label}>Status
                <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} style={input}><option>Active</option><option>In Maintenance</option><option>Retired</option></select>
              </label>
              <label style={label}>Odometer (km)
                <input type="number" min="0" value={form.odometer} onChange={e => setForm({ ...form, odometer: e.target.value })} style={input} />
              </label>
              <label style={label}>Insurance until
                <input type="date" value={form.insuranceExpiry} onChange={e => setForm({ ...form, insuranceExpiry: e.target.value })} style={input} />
              </label>
            </div>
            <label style={label}>Driver
              <select value={form.driverId} onChange={e => setForm({ ...form, driverId: e.target.value })} style={input}>
                <option value="">No driver</option>
                {drivers.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </label>
            {notice?.type === 'error' && <div className="admin-save-msg error" role="alert">{notice.text}</div>}
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button type="submit" className="admin-btn admin-btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
              <button type="button" className="admin-btn admin-btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
