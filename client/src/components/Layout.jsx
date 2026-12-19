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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, formatDateTime } from '../services/api';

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
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);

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
                className="card"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 38,
                  width: 320,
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

        <main className="main-area">{children}</main>
      </div>
    </div>
  );
}
