import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api, { getAllContentPages } from '../../../services/api';
import { AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useAdminAuth } from '../../../context/AdminAuthContext';

const PIE_COLORS = ['#1D4ED8', '#F97316', '#16A34A', '#EAB308', '#7C3AED', '#DC2626'];

const QUICK_PAGES = [
  { key: 'branding', label: 'Branding & logo', icon: 'fa-palette', link: '/admin/branding' },
  { key: 'home', label: 'Home page', icon: 'fa-house' },
  { key: 'about', label: 'About', icon: 'fa-circle-info' },
  { key: 'services', label: 'Services', icon: 'fa-boxes-stacking' },
  { key: 'food-shipping', label: 'Food shipping', icon: 'fa-jar' },
  { key: 'contact', label: 'Contact', icon: 'fa-envelope' },
  { key: 'branches', label: 'Branches', icon: 'fa-location-dot' },
  { key: 'tracking', label: 'Tracking', icon: 'fa-satellite-dish' },
  { key: 'calculator', label: 'Price calculator', icon: 'fa-calculator' },
  { key: 'customs-guide', label: 'Customs guide', icon: 'fa-file-shield' },
  { key: 'book-pickup', label: 'Book pickup', icon: 'fa-truck-fast' },
];

const EMPTY_STATS = { totalBookings: 0, activeShipments: 0, totalShipments: 0, unreadMessages: 0, recentBookings: [] };

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const inrShort = (n) => (n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${n}`);

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const STATUS_TONE = { Delivered: 'green', Cancelled: 'red', 'Picked Up': 'blue', 'In Transit': 'blue', 'Out for Delivery': 'amber' };

function EmptyChart({ icon, text }) {
  return (
    <div className="as-empty as-empty-chart">
      <i className={`fa-solid ${icon}`}></i>
      <p>{text}</p>
    </div>
  );
}

export default function AdminHome() {
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'super-admin';
  const firstName = (admin?.name || '').split(' ')[0];

  const { data: pages = [] } = useQuery({
    queryKey: ['adminPages'],
    queryFn: async () => (await getAllContentPages()).data || [],
    enabled: isSuperAdmin,
  });

  const { data: stats = EMPTY_STATS } = useQuery({
    queryKey: ['adminStats'],
    queryFn: async () => {
      const res = await api.get('/admin/stats');
      return res.success ? res.stats : EMPTY_STATS;
    },
    refetchInterval: 10000,
  });

  const { data: revenueData = [] } = useQuery({
    queryKey: ['adminRevenueAnalytics'],
    queryFn: async () => (await api.get('/analytics/revenue')).data || [],
  });

  const { data: shipmentData = [] } = useQuery({
    queryKey: ['adminShipmentAnalytics'],
    queryFn: async () => (await api.get('/analytics/shipments')).data || [],
  });

  const revenueTotal = revenueData.reduce((sum, d) => sum + (Number(d.revenue) || 0), 0);
  const shipmentTotal = shipmentData.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  const STAT_CARDS = [
    { label: 'Pickup bookings', value: stats.totalBookings, icon: 'fa-calendar-check', tone: 'blue', to: '/admin/bookings' },
    { label: 'Shipments on the way', value: stats.activeShipments, icon: 'fa-truck-fast', tone: 'orange', to: '/admin/shipments' },
    { label: 'All shipments', value: stats.totalShipments, icon: 'fa-box', tone: 'green', to: '/admin/shipments' },
    { label: 'Unread messages', value: stats.unreadMessages, icon: 'fa-envelope', tone: 'amber', to: '/admin/messages' },
  ];

  const QUICK_ACTIONS = [
    { label: 'Create shipment', icon: 'fa-plus', to: '/admin/create-shipment', primary: true },
    { label: 'Pickup bookings', icon: 'fa-calendar-check', to: '/admin/bookings' },
    { label: 'Dispatch drivers', icon: 'fa-route', to: '/admin/dispatch' },
    ...(isSuperAdmin ? [{ label: 'Domestic prices', icon: 'fa-indian-rupee-sign', to: '/admin/domestic-prices' }] : []),
  ];

  return (
    <div className="admin-panel-content as-home">
      {/* Greeting + quick actions */}
      <section className="as-hello">
        <div>
          <h1>{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
          <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="as-actions">
          {QUICK_ACTIONS.map(a => (
            <Link key={a.to} to={a.to} className={`admin-btn ${a.primary ? 'admin-btn-primary' : 'admin-btn-outline'}`}>
              <i className={`fa-solid ${a.icon}`}></i> {a.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Stat cards */}
      <div className="admin-stats-grid">
        {STAT_CARDS.map(c => (
          <Link key={c.label} to={c.to} className="admin-stat-card as-stat-link">
            <div className={`admin-stat-icon as-tone-${c.tone}`}><i className={`fa-solid ${c.icon}`}></i></div>
            <div>
              <div className="admin-stat-value">{Number(c.value || 0).toLocaleString('en-IN')}</div>
              <div className="admin-stat-label">{c.label}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Charts */}
      <div className="as-grid-2-1">
        <div className="as-card">
          <div className="as-card-head">
            <div>
              <h3>Revenue</h3>
              <span className="as-muted">Last 30 days</span>
            </div>
            {revenueData.length > 0 && <strong className="as-big">{inr(revenueTotal)}</strong>}
          </div>
          {revenueData.length === 0 ? (
            <EmptyChart icon="fa-chart-line" text="No payments recorded in the last 30 days." />
          ) : (
            <div className="as-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="asRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1D4ED8" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false}
                    tickFormatter={(t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} minTickGap={24} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} tickFormatter={inrShort} width={48} />
                  <Tooltip formatter={(v) => [inr(v), 'Revenue']}
                    labelFormatter={(t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', boxShadow: '0 8px 24px rgba(15,23,42,.08)' }} />
                  <Area type="monotone" dataKey="revenue" stroke="#1D4ED8" strokeWidth={2.5} fill="url(#asRevenue)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="as-card">
          <div className="as-card-head">
            <div>
              <h3>Shipments by status</h3>
              <span className="as-muted">All time</span>
            </div>
          </div>
          {shipmentData.length === 0 ? (
            <EmptyChart icon="fa-chart-pie" text="No shipments yet." />
          ) : (
            <div className="as-donut-wrap">
              <div className="as-donut">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={shipmentData} innerRadius="62%" outerRadius="92%" paddingAngle={2} dataKey="value" stroke="none">
                      {shipmentData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="as-donut-center"><strong>{shipmentTotal}</strong><span>total</span></div>
              </div>
              <ul className="as-legend">
                {shipmentData.map((d, i) => (
                  <li key={d.name}>
                    <span className="as-legend-dot" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span>{d.name}</span>
                    <strong>{d.value}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Recent pickups */}
      <div className="as-card as-card-flush">
        <div className="as-card-head">
          <div>
            <h3>Latest pickup bookings</h3>
            <span className="as-muted">Newest 5</span>
          </div>
          <Link to="/admin/bookings" className="as-link">View all <i className="fa-solid fa-arrow-right"></i></Link>
        </div>
        {stats.recentBookings?.length ? (
          <div className="admin-table-wrapper as-table-plain">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>AWB</th>
                  <th>Pickup address</th>
                  <th>Status</th>
                  <th>Booked</th>
                  <th aria-label="Map"></th>
                </tr>
              </thead>
              <tbody>
                {stats.recentBookings.map(b => (
                  <tr key={b._id}>
                    <td>
                      <div className="as-strong">{b.senderName}</div>
                      <div className="as-muted">{b.senderPhone}</div>
                    </td>
                    <td><span className="as-mono">{b.awb}</span></td>
                    <td><div className="as-ellipsis" title={b.senderAddress}>{b.senderAddress}</div></td>
                    <td><span className={`as-pill as-pill-${STATUS_TONE[b.status] || 'gray'}`}>{b.status || 'Pending'}</span></td>
                    <td className="as-muted">{b.createdAt ? timeAgo(b.createdAt) : '—'}</td>
                    <td className="as-right">
                      {b.location?.lat ? (
                        <a className="as-link" href={`https://www.google.com/maps/search/?api=1&query=${b.location.lat},${b.location.lng}`} target="_blank" rel="noreferrer">
                          <i className="fa-solid fa-location-dot"></i> Map
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="as-empty">
            <i className="fa-solid fa-calendar-check"></i>
            <p>No pickup bookings yet. New bookings from the customer app will show here.</p>
          </div>
        )}
      </div>

      {/* Website pages (super admin) */}
      {isSuperAdmin && (
        <div className="as-card">
          <div className="as-card-head">
            <div>
              <h3>Edit website pages</h3>
              <span className="as-muted">Changes show on the live website after you save</span>
            </div>
          </div>
          <div className="as-page-grid">
            {QUICK_PAGES.map(page => {
              const dbPage = pages.find(p => p.page === page.key);
              return (
                <Link key={page.key} to={page.link || `/admin/pages/${page.key}`} className="as-page-tile">
                  <span className="as-page-ico"><i className={`fa-solid ${page.icon}`}></i></span>
                  <span className="as-page-text">
                    <strong>{page.label}</strong>
                    <small>{page.link ? 'Logo and colours' : dbPage ? `Updated ${new Date(dbPage.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'Not edited yet'}</small>
                  </span>
                  <i className="fa-solid fa-chevron-right as-page-arrow"></i>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
