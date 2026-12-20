import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PhoneIncoming,
  Users,
  UserPlus,
  ShieldCheck,
  CalendarClock,
  Navigation,
  Map,
  GraduationCap,
  FileBadge2,
  CarFront,
  CalendarOff,
  Wallet,
  Settings,
  Bell,
  Grid,
  LogOut,
  HelpCircle,
  Menu,
  X,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, formatDateTime } from '../services/api';
import { SCHOOL_CONTACT } from './SchoolContactCard';

const ALL_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/enquiries', label: 'Enquiries', icon: PhoneIncoming, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/learners', label: 'Learners', icon: Users, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/learners/new', label: 'Create Learner', icon: UserPlus, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/users', label: 'Users & Staff', icon: ShieldCheck, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/scheduling', label: 'Scheduling', icon: CalendarClock, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/instructor', label: 'Instructor Hub', icon: Navigation, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'INSTRUCTOR', 'STAFF'] },
  { to: '/routes', label: 'Training Routes', icon: Map, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/training', label: 'Training', icon: GraduationCap, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/licences', label: 'Licence & RTO', icon: FileBadge2, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/fleet', label: 'Fleet', icon: CarFront, roles: ['ADMIN', 'EMPLOYEE'] },
  { to: '/vehicle-allotment', label: 'Vehicle Allotment', icon: CarFront, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/instructor/vehicle-inspection', label: 'Vehicle Inspection', icon: CarFront, roles: ['EMPLOYEE'], subRoles: ['INSTRUCTOR'] },
  { to: '/leaves', label: 'Leaves', icon: CalendarOff, roles: ['ADMIN', 'EMPLOYEE'] },
  { to: '/finance', label: 'Finance', icon: Wallet, roles: ['ADMIN', 'EMPLOYEE', 'USER'], subRoles: ['OWNER', 'STAFF', 'HR', 'LEARNER', 'PARENT'] },
  { to: '/config', label: 'Configuration', icon: Settings, roles: ['ADMIN'] },
  { to: '/help', label: 'Help & FAQs', icon: HelpCircle, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    api.get('/notifications')
      .then((res) => setNotifications(res.data || []))
      .catch(() => setNotifications([]));
  }, [user?.id]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const items = ALL_NAV.filter((n) => {
    if (!n.roles.includes(user?.role)) return false;
    if (n.subRoles && user?.role !== 'ADMIN' && !n.subRoles.includes(user?.subRole)) return false;
    return true;
  });
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div>
      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <NavLink to="/" className="brand">
            <span className="brand-mark">
              <Grid size={15} />
            </span>
            <span>firstgear</span>
          </NavLink>

          <nav className="top-nav">
            {items.slice(0, 7).map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="topbar-right">
          <span className="topbar-company">FirstGear (Pune)</span>
          <div style={{ position: 'relative' }}>
            <button
              className="icon-btn"
              title="Notifications"
              onClick={() => setNotifOpen((prev) => !prev)}
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="notif-dot">{unreadCount}</span>}
            </button>

            {notifOpen && (
              <div
                className="card notif-dropdown"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 38,
                  width: 320,
                  maxWidth: 'calc(100vw - 24px)',
                  maxHeight: 340,
                  overflowY: 'auto',
                  zIndex: 80,
                  color: '#1f2937',
                  padding: 12,
                  boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 13 }}>Notifications</strong>
                  <span style={{ fontSize: 11, color: '#7c8594' }}>{notifications.length} total</span>
                </div>
                {notifications.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#7c8594', padding: '10px 0' }}>No notifications yet.</div>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '8px 0',
                        borderTop: '1px solid #f0f1f4',
                        whiteSpace: 'normal',
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{n.title}</div>
                      <div style={{ fontSize: 11.5, color: '#4b5563', marginTop: 2 }}>{n.message}</div>
                      <div style={{ fontSize: 10.5, color: '#9ca3af', marginTop: 3 }}>
                        {formatDateTime(n.createdAt)} · {n.channel.replaceAll('_', ' ')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="user-pill">
            <span className="avatar">{initials}</span>
            <span>{user?.name}</span>
          </div>
          <button className="icon-btn" onClick={handleLogout} title="Sign Out">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* Main Shell */}
      <div className="app-shell">
        <aside className="sidebar">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="sidebar-role-tag">
            <div><strong>{user?.role}</strong> · {user?.subRole}</div>
            <div style={{ marginTop: 2 }}>FirstGear Driving School</div>
          </div>
        </aside>

        <main className="main-area">
          {children}

          <footer className="school-footer">
            <div className="school-footer-brand">
              <strong>{SCHOOL_CONTACT.name}</strong>
              <span>{SCHOOL_CONTACT.hours}</span>
            </div>
            <div className="school-footer-meta">
              <span><MapPin size={13} /> {SCHOOL_CONTACT.address}</span>
              <a href={`tel:${SCHOOL_CONTACT.phonePrimary.replace(/\s+/g, '')}`}>
                <Phone size={13} /> {SCHOOL_CONTACT.phonePrimary}
              </a>
              <a href={`mailto:${SCHOOL_CONTACT.email}`}>
                <Mail size={13} /> {SCHOOL_CONTACT.email}
              </a>
              <NavLink to="/help" className="ref-link">FAQs &amp; Support</NavLink>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="mobile-drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav className="mobile-drawer" aria-label="Mobile navigation">
            <div className="mobile-drawer-header">
              <strong>Navigation</strong>
              <button
                type="button"
                className="mobile-drawer-close"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="mobile-drawer-links">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
            <div className="sidebar-role-tag">
              <div><strong>{user?.role}</strong> · {user?.subRole}</div>
              <div style={{ marginTop: 2 }}>{SCHOOL_CONTACT.name}</div>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
