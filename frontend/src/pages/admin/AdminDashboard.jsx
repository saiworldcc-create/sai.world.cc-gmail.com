import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { io } from 'socket.io-client';
import { Routes, Route, Link, useLocation, Navigate, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAdminAuth } from '../../context/AdminAuthContext';
import AdminHome from './panels/AdminHome';
import PageEditor from './panels/PageEditor';
import ShipmentsManager from './panels/ShipmentsManager';
import BookingsManager from './panels/BookingsManager';
import MessagesManager from './panels/MessagesManager';
import MediaLibrary from './panels/MediaLibrary';
import BrandingManager from './panels/BrandingManager';
import ContactManager from './panels/ContactManager';
import AdminSettings from './panels/AdminSettings';
import StaffManager from './panels/StaffManager';
import CustomersManager from './panels/CustomersManager';
import AdminCreateShipment from './AdminCreateShipment';
import RateManager from './panels/RateManager';
import DomesticPriceManager from './panels/DomesticPriceManager';
import EcommerceManager from './panels/EcommerceManager';
import DispatchManager from './panels/DispatchManager';
import EnterpriseAWBManager from './panels/EnterpriseAWBManager';
import AdminFleet from './panels/AdminFleet'; // Phase 12
import { getNewOrderCount, getAdminNotifications, markNotificationsRead, socketOrigin } from '../../services/api';

const getNavGroups = (role) => {
  const isSuper = role === 'super-admin';
  return [
    {
      group: 'Dashboard',
      icon: 'fa-gauge-high',
      items: [
        { path: '/admin/dashboard', icon: 'fa-chart-line', label: 'Overview' }
      ]
    },
    {
      group: 'Operations',
      icon: 'fa-box-archive',
      items: [
        { path: '/admin/shipments', icon: 'fa-box-open', label: 'Shipments' },
        { path: '/admin/create-shipment', icon: 'fa-truck-fast', label: 'Create shipment' },
        { path: '/admin/enterprise-awb', icon: 'fa-globe', label: 'Enterprise AWB' },
        { path: '/admin/dispatch', icon: 'fa-map-location-dot', label: 'Dispatch' },
        { path: '/admin/fleet', icon: 'fa-truck', label: 'Vehicles' },
        { path: '/admin/bookings', icon: 'fa-calendar-check', label: 'Bookings' },
        ...(isSuper ? [{ path: '/admin/rate-manager', icon: 'fa-file-invoice-dollar', label: 'International rates' }] : []),
        ...(isSuper ? [{ path: '/admin/domestic-prices', icon: 'fa-indian-rupee-sign', label: 'Domestic prices' }] : []),
        ...(isSuper ? [{ path: '/admin/customers', icon: 'fa-users', label: 'Customers' }] : []),
        ...(isSuper ? [{ path: '/admin/ecommerce', icon: 'fa-store', label: 'E-Commerce' }] : [])
      ]
    },
    {
      group: 'Website',
      icon: 'fa-laptop-file',
      items: [
        ...(isSuper ? [{ path: '/admin/pages', icon: 'fa-file-pen', label: 'Page editor' }] : []),
        ...(isSuper ? [{ path: '/admin/branding', icon: 'fa-palette', label: 'Branding & logo' }] : []),
        ...(isSuper ? [{ path: '/admin/media', icon: 'fa-images', label: 'Media library' }] : [])
      ]
    },
    {
      group: 'Administration',
      icon: 'fa-shield-halved',
      items: [
        { path: '/admin/messages', icon: 'fa-envelope', label: 'Messages' },
        ...(isSuper ? [{ path: '/admin/contact-settings', icon: 'fa-address-book', label: 'Contact & branches' }] : []),
        ...(isSuper ? [{ path: '/admin/staff', icon: 'fa-users-gear', label: 'Staff' }] : []),
        { path: '/admin/settings', icon: 'fa-gear', label: 'Settings' }
      ]
    }
  ].filter(g => g.items.length > 0);
};

// Pages only the super admin may open (the menu hides them; this also covers typed addresses)
function SuperOnly({ isSuper, children }) {
  if (isSuper) return children;
  return (
    <div className="as-card as-empty" style={{ maxWidth: 520, margin: '40px auto' }}>
      <i className="fa-solid fa-lock" aria-hidden="true"></i>
      <h3 style={{ margin: '4px 0 6px', color: 'var(--as-ink)' }}>Super admin only</h3>
      <p>This page can only be opened by the super admin. Please ask them if you need a change here.</p>
      <Link to="/admin/dashboard" className="btn btn-teal btn-sm" style={{ marginTop: 14, display: 'inline-flex' }}>Back to overview</Link>
    </div>
  );
}

const ROLE_LABELS = { 'super-admin': 'Super admin', 'branch-manager': 'Branch manager', 'customs-officer': 'Customs officer', 'delivery-agent': 'Delivery agent' };

const getNavItems = (role) => getNavGroups(role).flatMap(g => g.items);

export default function AdminDashboard() {
  const { admin, logout } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'super-admin';
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 900);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  // Phase 2: Enterprise WebSockets Integration
  useEffect(() => {
    if (!admin) return;
    
    // Connect to WebSocket Server
    // The server only sends staff alerts to connections that carry a valid admin login
    const socket = io(socketOrigin(), { auth: { token: localStorage.getItem('sai_admin_token') || '' } });

    socket.on('connect', () => {
      socket.emit('admin_join');
    });

    socket.on('new_notification', (newNotif) => {
      // Invalidate queries to instantly flash the UI without polling
      queryClient.invalidateQueries(['adminNotifications']);
      
      // Optionally show a native browser notification if permitted
      if (Notification.permission === 'granted') {
        new Notification('Sai Logistics', { body: newNotif.message });
      }
    });


    return () => {
      socket.disconnect();
    };
  }, [admin, queryClient]);

  // React Query: Poll for new orders every 8s
  const { data: newOrderCount = 0 } = useQuery({
    queryKey: ['adminNewOrderCount'],
    queryFn: async () => {
      const res = await getNewOrderCount();
      return res.count || 0;
    },
    refetchInterval: 8000,
    enabled: admin?.role === 'super-admin'
  });

  // React Query: Poll for notifications every 8s
  const { data: notifData = { notifications: [], unreadCount: 0 } } = useQuery({
    queryKey: ['adminNotifications'],
    queryFn: async () => {
      const res = await getAdminNotifications();
      return { notifications: res.notifications || [], unreadCount: res.unreadCount || 0 };
    },
    refetchInterval: 8000,
    enabled: !!admin
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries(['adminNotifications']);
    }
  });

  const { notifications, unreadCount: unreadNotifs } = notifData;

  const handleOpenNotifications = () => {
    const willOpen = !showNotifDropdown;
    setShowNotifDropdown(willOpen);
    if (willOpen && unreadNotifs > 0) {
      markReadMutation.mutate();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showLogoutModal) setShowLogoutModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showLogoutModal]);

  const handleConfirmLogout = () => {
    setShowLogoutModal(false);
    logout();
  };

  const navGroups = getNavGroups(admin?.role);
  const currentItem = getNavItems(admin?.role).find(n => location.pathname.startsWith(n.path));
  const roleLabel = ROLE_LABELS[admin?.role] || 'Staff';
  const closeOnMobile = () => { if (window.innerWidth <= 900) setSidebarOpen(false); };

  return (
    <div className={`admin-layout admin-sky${sidebarOpen ? ' sidebar-open' : ' sidebar-collapsed'}`}>
      {sidebarOpen && <div className="as-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />}
      {/* Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-header">
          <Link to="/admin/dashboard" className="admin-sidebar-logo" title="Sai International Couriers" onClick={closeOnMobile}>
            <img src="/assets/images/sai_logo_transparent.png" alt="Sai International" className="admin-sidebar-logo-img" />
            {sidebarOpen && <span className="as-brand-tag">Admin</span>}
          </Link>
          <button className="admin-sidebar-toggle" onClick={() => setSidebarOpen(p => !p)} title={sidebarOpen ? 'Collapse menu' : 'Expand menu'} aria-label={sidebarOpen ? 'Collapse menu' : 'Expand menu'}>
            <i className={`fa-solid fa-angles-${sidebarOpen ? 'left' : 'right'}`}></i>
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          {navGroups.map(group => (
            <div key={group.group} className="as-nav-group">
              {group.group !== 'Dashboard' && (sidebarOpen ? <div className="as-nav-label">{group.group}</div> : <div className="as-nav-sep" />)}
              {group.items.map(item => {
                const active = location.pathname.startsWith(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={closeOnMobile}
                    className={`admin-nav-link${active ? ' active' : ''}`}
                    title={!sidebarOpen ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                  >
                    <i className={`fa-solid ${item.icon}`}></i>
                    {sidebarOpen && <span>{item.label}</span>}
                    {item.label === 'E-Commerce' && newOrderCount > 0 && (
                      <span className="as-nav-count">{newOrderCount}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <Link to="/" target="_blank" className="admin-nav-link" title={!sidebarOpen ? 'View website' : undefined}>
            <i className="fa-solid fa-arrow-up-right-from-square"></i>
            {sidebarOpen && <span>View website</span>}
          </Link>
          <button type="button" onClick={() => setShowLogoutModal(true)} className="admin-nav-link admin-logout-btn" title={!sidebarOpen ? 'Log out' : undefined}>
            <i className="fa-solid fa-right-from-bracket"></i>
            {sidebarOpen && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="admin-main">
        {/* Topbar */}
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button className="admin-mobile-toggle" onClick={() => setSidebarOpen(p => !p)} aria-label="Open menu">
              <i className="fa-solid fa-bars"></i>
            </button>
            <div>
              <h2 className="admin-page-title">{currentItem?.label || 'Admin'}</h2>
              <div className="as-crumb">{(currentItem && navGroups.find(g => g.items.some(i => i.path === currentItem.path))?.group) || 'Sai Admin'}</div>
            </div>
          </div>
          <div className="admin-topbar-right">
            {/* Notification Bell */}
            <div className="as-notif">
              <button className="as-icon-btn" onClick={handleOpenNotifications} aria-label="Notifications" title="Notifications">
                <i className="fa-regular fa-bell"></i>
                {unreadNotifs > 0 && <span className="as-badge">{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>}
              </button>

              {showNotifDropdown && (
                <>
                  <div className="as-click-away" onClick={() => setShowNotifDropdown(false)} />
                  <div className="as-notif-panel">
                    <div className="as-notif-head">
                      <h4>Notifications</h4>
                      <span>{notifications.filter(n => !n.isRead).length} new</span>
                    </div>
                    <div className="as-notif-list">
                      {notifications.length === 0 ? (
                        <div className="as-notif-empty">
                          <i className="fa-regular fa-bell-slash"></i>
                          <p>You're all caught up</p>
                        </div>
                      ) : (
                        notifications.map(notif => {
                          const isUnread = !notif.isRead;
                          const diffSec = Math.floor((Date.now() - new Date(notif.createdAt).getTime()) / 1000);
                          let timeAgo;
                          if (diffSec < 60) timeAgo = 'Just now';
                          else if (diffSec < 3600) timeAgo = `${Math.floor(diffSec / 60)} min ago`;
                          else if (diffSec < 86400) timeAgo = `${Math.floor(diffSec / 3600)}h ago`;
                          else if (diffSec < 172800) timeAgo = 'Yesterday';
                          else timeAgo = new Date(notif.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

                          return (
                            <div key={notif._id} className={`as-notif-item${isUnread ? ' unread' : ''}`}>
                              <div className="as-notif-row">
                                <strong>{notif.title}</strong>
                                <span>{timeAgo}</span>
                              </div>
                              <p>{notif.message}</p>
                              {notif.link && (
                                <Link to={notif.link} onClick={() => setShowNotifDropdown(false)}>View details →</Link>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="admin-user-badge">
              <div className="admin-user-avatar">{admin?.name?.[0]?.toUpperCase() || 'A'}</div>
              <div className="as-user-text">
                <div className="admin-user-name">{admin?.name}</div>
                <div className="admin-user-role">{roleLabel}</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="admin-content">
          <Routes>
            <Route path="dashboard" element={<AdminHome />} />
            <Route path="pages" element={<SuperOnly isSuper={isSuperAdmin}><PageEditor /></SuperOnly>} />
            <Route path="pages/:page" element={<SuperOnly isSuper={isSuperAdmin}><PageEditor /></SuperOnly>} />
            <Route path="shipments" element={<ShipmentsManager />} />
            <Route path="create-shipment" element={<AdminCreateShipment />} />
            <Route path="enterprise-awb" element={<EnterpriseAWBManager />} />
            <Route path="dispatch" element={<DispatchManager />} />
            <Route path="fleet" element={<AdminFleet />} />
            <Route path="bookings" element={<BookingsManager />} />
            <Route path="messages" element={<MessagesManager />} />
            <Route path="media" element={<SuperOnly isSuper={isSuperAdmin}><MediaLibrary /></SuperOnly>} />
            <Route path="branding" element={<SuperOnly isSuper={isSuperAdmin}><BrandingManager /></SuperOnly>} />
            <Route path="contact-settings" element={<SuperOnly isSuper={isSuperAdmin}><ContactManager /></SuperOnly>} />
            <Route path="customers" element={<SuperOnly isSuper={isSuperAdmin}><CustomersManager /></SuperOnly>} />
            <Route path="staff" element={<SuperOnly isSuper={isSuperAdmin}><StaffManager /></SuperOnly>} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="rate-manager" element={<SuperOnly isSuper={isSuperAdmin}><RateManager /></SuperOnly>} />
            <Route path="domestic-prices" element={<SuperOnly isSuper={isSuperAdmin}><DomesticPriceManager /></SuperOnly>} />
            <Route path="ecommerce" element={<SuperOnly isSuper={isSuperAdmin}><EcommerceManager /></SuperOnly>} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Routes>
        </main>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutModal && createPortal(
        <div 
          className="admin-modal-overlay" 
          onClick={() => setShowLogoutModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
        >
          <div 
            className="admin-modal admin-logout-modal" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-logout-icon-wrap">
              <i className="fa-solid fa-right-from-bracket"></i>
            </div>
            <h3 id="logout-modal-title" className="admin-logout-title">Log out?</h3>
            <p className="admin-logout-desc">
              You will need to sign in again. Unsaved changes in the page editor will be lost.
            </p>
            <div className="admin-logout-actions">
              <button 
                type="button" 
                className="admin-btn admin-btn-outline" 
                onClick={() => setShowLogoutModal(false)}
                autoFocus
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="admin-btn admin-btn-danger" 
                onClick={handleConfirmLogout}
              >
                Log out
              </button>
            </div>
          </div>
        </div>, document.body
      )}
    </div>
  );
}
