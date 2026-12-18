import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Search,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  ChevronRight,
  X,
} from 'lucide-react';
import { useUser } from '../../context/UserContext';
import { getDeliveryTasks } from '../../services/api';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { startLocation, stopLocation } from '../../services/driverLocation';
import '../../styles/customer-sky-theme.css';
import '../../styles/delivery-sky.css';

const DISPATCH_PHONE = '+919059949365';

/**
 * Work out what the driver has to do for a task.
 *  pickup   – not collected yet: go to the SENDER
 *  delivery – out for delivery: go to the RECEIVER
 *  transit  – with the airline / partner carrier: nothing to drive to
 *  done     – delivered
 */
export function taskStage(status = '') {
  const s = status.toLowerCase();
  if (s.includes('delivered')) return 'done';
  if (s.includes('out for delivery')) return 'delivery';
  if (s.includes('picked') || s.includes('transit') || s.includes('customs') || s.includes('flight')) return 'transit';
  return 'pickup';
}

const STAGE_LABEL = { pickup: 'Pickup', delivery: 'Deliver', transit: 'In transit', done: 'Delivered' };

export const mapsLink = (address) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

export default function DeliveryDashboard() {
  const { user, logout, loading: authLoading } = useUser();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('todo'); // 'todo' | 'pickup' | 'delivery' | 'transit' | 'done'
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedAwb, setCopiedAwb] = useState(null);
  // Saved offline updates are sent as soon as the app is open with internet
  const { queueCount, syncMessage } = useOfflineQueue(user?._id || user?.id);

  useEffect(() => {
    if (authLoading) return undefined; // wait until the saved session has been checked
    if (!user || user.role !== 'delivery_partner') {
      navigate('/delivery/login');
      return undefined;
    }
    fetchTasks();
    const interval = setInterval(fetchTasks, 15000); // refresh every 15 s
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading]);

  const fetchTasks = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await getDeliveryTasks();
      // api client already unwraps the body: { success, data: [...] }
      const list = Array.isArray(res?.data) ? res.data : [];
      setTasks(list);
      setLoadError('');
      // Keep sharing location while any of my parcels is out for delivery (even from this screen)
      if (list.some(t => t.assignedToMe && (/out for delivery/i.test(t.status || '') || t.pickupStarted))) startLocation();
    } catch (err) {
      setLoadError('Could not load your jobs. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    stopLocation();
    logout('/delivery/login');
  };

  const handleCopyAwb = (awb, e) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(awb);
    setCopiedAwb(awb);
    setTimeout(() => setCopiedAwb(null), 2000);
  };

  const withStage = tasks.map(t => ({ ...t, stage: taskStage(t.status) }));
  const counts = withStage.reduce((acc, t) => { acc[t.stage] += 1; return acc; }, { pickup: 0, delivery: 0, transit: 0, done: 0 });
  const todoCount = counts.pickup + counts.delivery;

  const q = searchQuery.trim().toLowerCase();
  const visible = withStage.filter(t => {
    if (filter === 'todo' && !(t.stage === 'pickup' || t.stage === 'delivery')) return false;
    if (filter !== 'todo' && t.stage !== filter) return false;
    if (!q) return true;
    return [t.awb, t.receiver, t.sender, t.destination, t.senderAddress, t.receiverPhone, t.senderPhone]
      .some(v => (v || '').toLowerCase().includes(q));
  });

  const FILTERS = [
    { id: 'todo', label: 'To do', count: todoCount },
    { id: 'pickup', label: 'Pickups', count: counts.pickup },
    { id: 'delivery', label: 'Deliveries', count: counts.delivery },
    { id: 'transit', label: 'In transit', count: counts.transit },
    { id: 'done', label: 'Done', count: counts.done },
  ];

  const firstName = (user?.name || 'Driver').split(' ')[0];

  return (
    <div className="apple-app-shell theme-sky dlv-app">
      <div className="dlv-screen">
        <header className="dlv-topbar">
          <div className="dlv-topbar-id">
            <img src="/assets/images/sai_logo_transparent.png" alt="" aria-hidden="true" />
            <div>
              <strong>Hi, {firstName}</strong>
              <span>{todoCount === 0 ? 'No jobs waiting' : `${todoCount} job${todoCount === 1 ? '' : 's'} to do`}</span>
            </div>
          </div>
          <div className="dlv-topbar-actions">
            <button type="button" className="dlv-round-btn" onClick={() => fetchTasks(true)} disabled={refreshing} aria-label="Refresh jobs">
              <RefreshCw size={19} className={refreshing ? 'dlv-spin' : ''} />
            </button>
            <button type="button" className="dlv-round-btn" onClick={handleLogout} aria-label="Sign out">
              <LogOut size={19} />
            </button>
          </div>
        </header>

        {/* Today at a glance */}
        <section className="dlv-stats" aria-label="Today">
          <div><strong>{counts.pickup}</strong><span>Pickups</span></div>
          <div><strong>{counts.delivery}</strong><span>Deliveries</span></div>
          <div><strong>{counts.done}</strong><span>Done</span></div>
        </section>

        <div className="dlv-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search AWB, name, phone or area"
            aria-label="Search jobs"
          />
          {searchQuery && (
            <button type="button" className="dlv-icon-btn" onClick={() => setSearchQuery('')} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>

        <div className="dlv-filters" role="tablist" aria-label="Filter jobs">
          {FILTERS.map(f => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={filter === f.id ? 'is-on' : ''}
              onClick={() => setFilter(f.id)}
            >
              {f.label} <span>{f.count}</span>
            </button>
          ))}
        </div>

        {queueCount > 0 && <div className="dlv-banner is-warn" role="status"><span>{queueCount} update{queueCount === 1 ? '' : 's'} saved on this phone, waiting for internet.</span></div>}
        {syncMessage && <div className="dlv-banner" role="status"><span>{syncMessage}</span></div>}

        <main className="dlv-list">
          {loading ? (
            <div className="dlv-empty"><RefreshCw size={24} className="dlv-spin" /><p>Loading your jobs…</p></div>
          ) : loadError ? (
            <div className="dlv-empty"><p>{loadError}</p><button type="button" className="dlv-link-btn" onClick={() => fetchTasks(true)}>Try again</button></div>
          ) : visible.length === 0 ? (
            <div className="dlv-empty">
              <Package size={32} strokeWidth={1.5} />
              <p>{q ? 'No jobs match your search.' : filter === 'todo' ? 'All done for now. New jobs appear here.' : 'Nothing here.'}</p>
              {q && <button type="button" className="dlv-link-btn" onClick={() => setSearchQuery('')}>Clear search</button>}
            </div>
          ) : (
            visible.map(task => {
              const goTo = task.stage === 'pickup'
                ? { who: task.sender, role: 'Collect from', phone: task.senderPhone, address: task.senderAddress, callLabel: 'Call sender' }
                : task.stage === 'delivery'
                ? { who: task.receiver, role: 'Deliver to', phone: task.receiverPhone, address: task.destination, callLabel: 'Call receiver' }
                : { who: task.receiver, role: 'Going to', phone: null, address: task.destination, callLabel: null };
              const canNavigate = (task.stage === 'pickup' || task.stage === 'delivery') && goTo.address;

              return (
                <article
                  key={task._id || task.awb}
                  className={`dlv-job is-${task.stage}`}
                  onClick={() => navigate(`/delivery/task/${encodeURIComponent(task.awb)}`)}
                >
                  <div className="dlv-job-top">
                    <span className="dlv-job-tags">
                      <span className={`dlv-stage is-${task.stage}`}>{STAGE_LABEL[task.stage]}</span>
                      {task.assignedToMe && task.stage !== 'done' && <span className="dlv-stage is-mine">Assigned to you</span>}
                      {task.open && task.stage !== 'done' && <span className="dlv-stage">Open job</span>}
                    </span>
                    <button type="button" className="dlv-awb" onClick={(e) => handleCopyAwb(task.awb, e)} aria-label={`Copy AWB ${task.awb}`}>
                      <span>{task.awb}</span>
                      {copiedAwb === task.awb ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>

                  <div className="dlv-job-body">
                    <span className="dlv-job-role">{goTo.role}</span>
                    <strong className="dlv-job-name">{goTo.who || '—'}</strong>
                    {goTo.address && (
                      <p className="dlv-job-addr"><MapPin size={14} aria-hidden="true" /><span>{goTo.address}</span></p>
                    )}
                    <p className="dlv-job-meta">{task.contents || 'Parcel'}</p>
                  </div>

                  {task.stage !== 'done' && (
                    <div className="dlv-job-actions" onClick={(e) => e.stopPropagation()}>
                      {goTo.phone ? (
                        <a href={`tel:${goTo.phone}`} className="dlv-act"><Phone size={16} /><span>{goTo.callLabel}</span></a>
                      ) : (
                        <a href={`tel:${DISPATCH_PHONE}`} className="dlv-act"><Phone size={16} /><span>Call dispatch</span></a>
                      )}
                      {canNavigate && (
                        <a href={mapsLink(goTo.address)} target="_blank" rel="noopener noreferrer" className="dlv-act"><Navigation size={16} /><span>Navigate</span></a>
                      )}
                      <button type="button" className="dlv-act is-primary" onClick={() => navigate(`/delivery/task/${encodeURIComponent(task.awb)}`)}>
                        <span>Open</span><ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </main>

        <div className="dlv-scan-bar">
          <button type="button" className="dlv-btn-primary" onClick={() => navigate('/delivery/scan')}>
            <QrCode size={20} />
            <span>Scan parcel barcode</span>
          </button>
        </div>
      </div>
    </div>
  );
}
