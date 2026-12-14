import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAdminShipments, updateShipment, openShippingLabel } from '../../../services/api';

const STATUSES = ['Booked', 'Picked Up', 'Received at Branch', 'In Transit', 'Customs Clearance', 'Out for Delivery', 'Delivered', 'Exception', 'Cancelled'];

export default function ShipmentsManager() {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState('');

  const [showUpdateForm, setShowUpdateForm] = useState(false);
  const [updateForm, setUpdateForm] = useState({ awb: '', status: '', location: '', newLog: '' });
  const [labelBusy, setLabelBusy] = useState('');

  // React Query: Fetch shipments
  const { data: shipments = [], isLoading, isError, error: loadError } = useQuery({
    queryKey: ['adminShipments'],
    queryFn: async () => {
      const res = await getAdminShipments();
      return res.success ? res.shipments : [];
    },
    refetchInterval: 15000, // Auto refresh every 15s
  });

  // React Query: Update Shipment
  const updateMutation = useMutation({
    mutationFn: (data) => updateShipment(data.awb, data),
    onSuccess: () => {
      setMsg('✅ Tracking updated successfully!');
      setShowUpdateForm(false);
      queryClient.invalidateQueries(['adminShipments']);
      setTimeout(() => setMsg(''), 4000);
    },
    onError: (err) => {
      setMsg(`❌ ${err.message}`);
      setTimeout(() => setMsg(''), 4000);
    }
  });

  const handleUpdate = (e) => {
    e.preventDefault();
    if (['Delivered', 'Cancelled'].includes(updateForm.status) && !window.confirm(`Mark ${updateForm.awb} as ${updateForm.status}? The customer will see this.`)) return;
    updateMutation.mutate(updateForm);
  };

  const openUpdate = (s) => {
    setUpdateForm({
      awb: s.awb,
      status: s.status,
      location: '',
      newLog: ''
    });
    setShowUpdateForm(true);
  };

  const statusColor = { 'In Transit': '#1D4ED8', 'Out for Delivery': '#F97316', 'Delivered': '#27AE60', 'Pending': '#D5A85F' };

  return (
    <div className="admin-panel-content">
      <div className="admin-editor-header">
        <h2 className="admin-editor-title"><i className="fa-solid fa-box-archive"></i> Shipments</h2>
        <Link className="admin-btn admin-btn-primary" to="/admin/create-shipment">
          <i className="fa-solid fa-plus"></i> Create shipment
        </Link>
      </div>

      {msg && <div className={`admin-save-msg ${msg.startsWith('✅') ? 'success' : 'error'}`}>{msg}</div>}

      {isError && <div className="admin-save-msg error" role="alert">Could not load shipments: {loadError?.message}</div>}
      {isLoading ? (
        <div className="admin-loading"><i className="fa-solid fa-circle-notch fa-spin"></i> Loading shipments…</div>
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>AWB Number</th>
                <th>Origin → Destination</th>
                <th>Status</th>
                <th>Stage</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shipments.map(s => (
                <tr key={s.awb}>
                  <td><strong>{s.awb}</strong></td>
                  <td>{s.origin} → {s.destination}</td>
                  <td>
                    <span className="admin-status-badge" style={{ background: `${statusColor[s.status] || '#888'}20`, color: statusColor[s.status] || '#888' }}>
                      {s.status}
                    </span>
                  </td>
                  <td>{s.stage}/5</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <a href={`/tracking?awb=${s.awb}`} target="_blank" rel="noreferrer" className="admin-btn admin-btn-sm admin-btn-outline">
                        <i className="fa-solid fa-eye"></i> Track
                      </a>
                      <button className="admin-btn admin-btn-sm admin-btn-primary" onClick={() => openUpdate(s)}>
                        <i className="fa-solid fa-pen"></i> Update
                      </button>
                      <button className="admin-btn admin-btn-sm" style={{ background: '#0F172A', color: '#fff', border: 'none' }} disabled={labelBusy === s.awb}
                        onClick={async () => {
                          setLabelBusy(s.awb);
                          try { await openShippingLabel(s.awb); } catch (err) { setMsg(`❌ ${err.message || 'Could not open the label.'}`); }
                          setLabelBusy('');
                        }}>
                        <i className="fa-solid fa-print"></i> {labelBusy === s.awb ? 'Opening…' : 'Label'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Update Shipment Form */}
      {showUpdateForm && (
        <div className="admin-modal-overlay" onClick={() => setShowUpdateForm(false)}>
          <div className="admin-modal" onClick={e => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Update Tracking: {updateForm.awb}</h3>
              <button onClick={() => setShowUpdateForm(false)}><i className="fa-solid fa-xmark"></i></button>
            </div>
            <form onSubmit={handleUpdate} className="admin-modal-body">
              <div className="admin-field">
                <label className="admin-field-label">General Status</label>
                <select className="admin-field-input" value={updateForm.status} onChange={e => setUpdateForm({ ...updateForm, status: e.target.value })}>
                  {!STATUSES.includes(updateForm.status) && <option value={updateForm.status} disabled>{updateForm.status} (old wording)</option>}
                  {STATUSES.map(st => <option key={st}>{st}</option>)}
                </select>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#64748B', margin: '0 0 0.5rem' }}>The tracking page step follows the status automatically. "Delivered" and "Cancelled" ask you to confirm.</p>
              <hr style={{ border: 'none', borderTop: '1px solid #E2E8F0', margin: '1rem 0' }} />
              <h4 style={{ margin: '0 0 1rem 0', color: '#0F172A', fontSize: '0.9rem' }}>Add New Log Entry</h4>

              <div className="admin-field">
                <label className="admin-field-label">Log Activity / Detail</label>
                <input type="text" className="admin-field-input" placeholder="e.g. Departed RGIA Hyderabad" value={updateForm.newLog} onChange={e => setUpdateForm({ ...updateForm, newLog: e.target.value })} />
              </div>
              <div className="admin-field">
                <label className="admin-field-label">Location</label>
                <input type="text" className="admin-field-input" placeholder="e.g. Hyderabad Hub" value={updateForm.location} onChange={e => setUpdateForm({ ...updateForm, location: e.target.value })} />
              </div>

              <div className="admin-modal-footer">
                <button type="button" className="admin-btn admin-btn-outline" onClick={() => setShowUpdateForm(false)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-primary" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Updating…' : 'Update Shipment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
