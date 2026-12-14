import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminShipments, getAdminBookings, getDeliveryPartners,
  assignShipmentToDriver, assignBookingToDriver, socketOrigin,
} from '../../../services/api';
import { io } from 'socket.io-client';
import AdminMap from './AdminMap';

const OPEN_PICKUP = ['Pending', 'Confirmed'];
const idOf = (v) => (v && typeof v === 'object' ? v._id : v) || '';

function JobRow({ job, drivers, busy, onAssign, allowUnassign }) {
  const [choice, setChoice] = useState(idOf(job.assignedTo));
  useEffect(() => { setChoice(idOf(job.assignedTo)); }, [job.assignedTo]);

  const current = drivers.find(d => d._id === idOf(job.assignedTo));
  const changed = choice !== idOf(job.assignedTo);

  return (
    <li className="as-dispatch-job">
      <div className="as-dispatch-job-top">
        <span className="as-mono">{job.awb}</span>
        <span className={`as-pill ${current ? 'as-pill-green' : 'as-pill-amber'}`}>
          {current ? `With ${current.name}` : 'Not assigned'}
        </span>
      </div>
      <dl className="as-dispatch-meta">
        <div><dt>{job.kind === 'pickup' ? 'Pick up from' : 'From'}</dt><dd>{job.from || '—'}</dd></div>
        <div><dt>Deliver to</dt><dd>{[job.to, job.receiver].filter(Boolean).join(' · ') || '—'}</dd></div>
        {job.when && <div><dt>Pickup time</dt><dd>{job.when}</dd></div>}
      </dl>
      <div className="as-dispatch-actions">
        <select
          aria-label={`Driver for ${job.awb}`}
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value="" disabled={!allowUnassign}>{allowUnassign ? 'Any driver (not assigned)' : 'Choose a driver…'}</option>
          {drivers.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>
        <button
          type="button"
          className="btn btn-teal btn-sm"
          disabled={busy || !changed || (!choice && !allowUnassign)}
          onClick={() => onAssign(job, choice)}
        >
          {busy ? 'Saving…' : !changed ? (current ? 'Reassign' : 'Assign') : choice ? (current ? 'Reassign' : 'Assign') : 'Unassign'}
        </button>
      </div>
    </li>
  );
}

export default function DispatchManager() {
  const [pickups, setPickups] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [mapPoints, setMapPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { type: 'ok' | 'error', text }

  const fetchData = useCallback(async () => {
    setLoadError('');
    try {
      const [shipmentsRes, bookingsRes, driversRes] = await Promise.all([
        getAdminShipments(), getAdminBookings(), getDeliveryPartners(),
      ]);
      const allShipments = shipmentsRes.shipments || shipmentsRes.data || [];
      const allBookings = bookingsRes.bookings || bookingsRes.data || [];
      setShipments(allShipments.filter(s => s.status !== 'Delivered').map(s => ({
        kind: 'shipment', _id: s._id, awb: s.awb, assignedTo: s.assignedTo,
        from: s.origin || s.sender, to: s.destination, receiver: s.receiver,
      })));
      const driverList = driversRes.data || [];
      const recent = Date.now() - 12 * 60 * 60 * 1000; // positions older than 12 hours are stale
      setMapPoints(allShipments
        .filter(s => s.status !== 'Delivered' && s.liveLocation?.lat && s.liveLocation?.lng
          && new Date(s.liveLocation.timestamp || 0).getTime() > recent)
        .map(s => ({
          id: s._id, awb: s.awb, lat: Number(s.liveLocation.lat), lng: Number(s.liveLocation.lng), at: s.liveLocation.timestamp,
          title: driverList.find(d => d._id === idOf(s.assignedTo))?.name || 'Driver',
          subtitle: `${s.awb} → ${s.destination || ''}`,
        })));
      setPickups(allBookings.filter(b => OPEN_PICKUP.includes(b.status)).map(b => ({
        kind: 'pickup', _id: b._id, awb: b.awb, assignedTo: b.assignedTo,
        from: [b.senderName, b.senderAddress].filter(Boolean).join(', '),
        to: [b.receiverAddress, b.destCountry].filter(Boolean).join(', '),
        receiver: b.receiverName,
        when: [b.pickupDate, b.pickupTimeSlot].filter(Boolean).join(', '),
      })));
      setDrivers(driverList);
    } catch (error) {
      setLoadError(error.message || 'Could not load dispatch data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Move drivers on the map as their phones send new positions
  useEffect(() => {
    const socket = io(socketOrigin(), { auth: { token: localStorage.getItem('sai_admin_token') || '' } });
    socket.on('connect', () => socket.emit('admin_join'));
    socket.on('admin_fleet_update', (u) => {
      if (!u || !u.awb) return;
      setMapPoints(prev => {
        const lat = Number(u.lat);
        const lng = Number(u.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return prev;
        const hit = prev.find(p => p.awb === u.awb);
        if (hit) return prev.map(p => (p.awb === u.awb ? { ...p, lat, lng, at: u.timestamp } : p));
        return [...prev, { id: u.awb, awb: u.awb, lat, lng, at: u.timestamp, title: 'Driver', subtitle: u.awb }];
      });
    });
    return () => socket.close();
  }, []);

  const handleAssign = async (job, driverId) => {
    setBusyId(job._id);
    setNotice(null);
    try {
      if (job.kind === 'pickup') await assignBookingToDriver(job._id, driverId);
      else await assignShipmentToDriver(job._id, driverId);
      const name = drivers.find(d => d._id === driverId)?.name;
      setNotice({ type: 'ok', text: name ? `${job.awb} is now with ${name}.` : `${job.awb} is open to all drivers again.` });
      await fetchData();
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Could not save. Please try again.' });
    } finally {
      setBusyId(null);
    }
  };

  const jobCount = (driverId) =>
    [...pickups, ...shipments].filter(j => idOf(j.assignedTo) === driverId).length;

  if (loading) {
    return <div className="admin-panel"><div className="loading-spinner"><i className="fa-solid fa-circle-notch fa-spin"></i> Loading dispatch…</div></div>;
  }

  return (
    <div className="admin-panel">
      <div className="panel-header" style={{ marginBottom: '1.5rem' }}>
        <h2 className="admin-editor-title">Dispatch</h2>
        <p className="admin-editor-subtitle">Give pickups and parcels to drivers. A driver only sees jobs given to them, plus jobs not given to anyone.</p>
      </div>

      {loadError && <div className="as-dispatch-notice is-error" role="alert">{loadError}</div>}
      {notice && <div className={`as-dispatch-notice is-${notice.type}`} role="status">{notice.text}</div>}

      <AdminMap points={mapPoints} />

      <div className="as-dispatch-grid">
        <section className="as-card">
          <div className="as-card-head"><h3>Drivers ({drivers.length})</h3></div>
          {drivers.length === 0 ? (
            <div className="as-empty"><i className="fa-solid fa-user-slash"></i><p>No driver logins yet. Add one under Staff.</p></div>
          ) : (
            <ul className="as-dispatch-drivers">
              {drivers.map(d => {
                const n = jobCount(d._id);
                return (
                  <li key={d._id}>
                    <span className="as-dispatch-avatar" aria-hidden="true">{(d.name || '?').trim().charAt(0).toUpperCase()}</span>
                    <span className="as-dispatch-driver">
                      <strong>{d.name}</strong>
                      <small>{d.phone || d.email}</small>
                    </span>
                    <span className={`as-pill ${n ? 'as-pill-blue' : 'as-pill-gray'}`}>{n} {n === 1 ? 'job' : 'jobs'}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="as-dispatch-col">
          <section className="as-card">
            <div className="as-card-head">
              <h3>Pickups waiting ({pickups.length})</h3>
            </div>
            {pickups.length === 0 ? (
              <div className="as-empty"><i className="fa-solid fa-box-open"></i><p>No pickups waiting. New bookings appear here.</p></div>
            ) : (
              <ul className="as-dispatch-list">
                {pickups.map(job => (
                  <JobRow key={job._id} job={job} drivers={drivers} busy={busyId === job._id} onAssign={handleAssign} allowUnassign />
                ))}
              </ul>
            )}
          </section>

          <section className="as-card">
            <div className="as-card-head">
              <h3>Parcels on the way ({shipments.length})</h3>
            </div>
            {shipments.length === 0 ? (
              <div className="as-empty"><i className="fa-solid fa-truck-fast"></i><p>No parcels on the way right now.</p></div>
            ) : (
              <ul className="as-dispatch-list">
                {shipments.map(job => (
                  <JobRow key={job._id} job={job} drivers={drivers} busy={busyId === job._id} onAssign={handleAssign} allowUnassign={false} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
