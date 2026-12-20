import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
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
  Sparkles,
  Settings,
  Bell,
  LogOut,
  Search,
  ChevronDown,
  ChevronRight,
  UserCircle2,
  X,
  Menu,
  HelpCircle,
  KeyRound,
  ClipboardCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, formatDateTime } from '../services/api';
import BrandMotionLogo from './BrandMotionLogo';
import VoiceAssistant from './VoiceAssistant';

const ALL_NAV = [
  { to: '/', label: 'Dashboard', section: 'Overview', icon: LayoutDashboard, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/enquiries', label: 'Enquiries', section: 'Operations', icon: PhoneIncoming, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/learners', label: 'Learners', section: 'Operations', icon: Users, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/learners/new', label: 'Create Learner', section: 'Operations', icon: UserPlus, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/scheduling', label: 'Scheduling', section: 'Operations', icon: CalendarClock, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/instructor', label: 'Instructor Hub', section: 'Training', icon: Navigation, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'INSTRUCTOR', 'STAFF'] },
  { to: '/routes', label: 'Training Routes', section: 'Training', icon: Map, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/training', label: 'Training & Skills', section: 'Training', icon: GraduationCap, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/licences', label: 'Licence & RTO', section: 'Training', icon: FileBadge2, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/fleet', label: 'Fleet', section: 'Management', icon: CarFront, roles: ['ADMIN', 'EMPLOYEE'] },
  { to: '/vehicle-allotment', label: 'Vehicle Allotment', section: 'Management', icon: KeyRound, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/instructor/vehicle-inspection', label: 'Vehicle Inspection', section: 'Training', icon: ClipboardCheck, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'INSTRUCTOR', 'STAFF'] },
  { to: '/leaves', label: 'Leaves', section: 'Management', icon: CalendarOff, roles: ['ADMIN', 'EMPLOYEE'] },
  { to: '/finance', label: 'Finance', section: 'Management', icon: Wallet, roles: ['ADMIN', 'EMPLOYEE', 'USER'], subRoles: ['OWNER', 'STAFF', 'HR', 'LEARNER', 'PARENT'] },
  { to: '/users', label: 'Users & Staff', section: 'Management', icon: ShieldCheck, roles: ['ADMIN', 'EMPLOYEE'], subRoles: ['OWNER', 'STAFF', 'HR'] },
  { to: '/assistant', label: 'AI Assistant', section: 'Intelligence', icon: Sparkles, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
  { to: '/config', label: 'Configuration', section: 'Administration', icon: Settings, roles: ['ADMIN'] },
  { to: '/help', label: 'Help & FAQs', section: 'Support', icon: HelpCircle, roles: ['ADMIN', 'EMPLOYEE', 'USER'] },
];

const EXTRA_ROUTES = [
  { to: '/profile', label: 'My Profile', section: 'Account', icon: UserCircle2 },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');

  const notifRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    api.get('/notifications')
      .then((res) => setNotifications(res.data || []))
      .catch(() => setNotifications([]));
  }, [user?.id]);

  // Close popovers on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Ctrl+K / Cmd+K opens quick-jump command palette
  useEffect(() => {
    function handleKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        setPaletteQuery('');
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setNotifOpen(false);
        setMenuOpen(false);
        setMobileOpen(false);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Auto-close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Prevent background scroll when mobile nav drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  useEffect(() => {
    if (paletteOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const items = ALL_NAV.filter((n) => {
    if (!n.roles.includes(user?.role)) return false;
    if (n.subRoles && user?.role !== 'ADMIN' && !n.subRoles.includes(user?.subRole)) return false;
    return true;
  });

  // Group sidebar items cleanly by section
  const sections = [];
  for (const item of items) {
    let sec = sections.find((s) => s.title === item.section);
    if (!sec) {
      sec = { title: item.section, items: [] };
      sections.push(sec);
    }
    sec.items.push(item);
  }

  // Dynamic breadcrumb for current route
  const currentMeta =
    [...items, ...EXTRA_ROUTES].find((r) => r.to === location.pathname) ||
    items[0] || { label: 'Dashboard', section: 'Overview' };

  const paletteItems = [...items, ...EXTRA_ROUTES].filter((r) => {
    const q = paletteQuery.trim().toLowerCase();
    return !q || r.label.toLowerCase().includes(q) || r.section.toLowerCase().includes(q);
  });

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const shortName = (user?.name || '').split(' ')[0] || user?.name;

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigate('/login');
  }

  function jumpTo(path) {
    setPaletteOpen(false);
    setPaletteQuery('');
    navigate(path);
  }

  return (
    <div>
      {/* Clean Modern SaaS Topbar */}
      <header className="topbar">
        {/* Left: Mobile Hamburger + Brand + Breadcrumb */}
        <div className="topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} />
          </button>

          <NavLink to="/" className="brand">
            <BrandMotionLogo />
            <span className="brand-wordmark">
              first<span className="brand-gear">gear</span>
            </span>
          </NavLink>

          <span className="topbar-divider" aria-hidden="true" />

          <div className="topbar-breadcrumb" aria-label="Current location">
            <span className="crumb-section">{currentMeta.section}</span>
            <ChevronRight size={13} className="crumb-sep" />
            <span className="crumb-page">{currentMeta.label}</span>
          </div>
        </div>

        {/* Center: Global Quick-Jump Trigger (Ctrl+K) */}
        <button
          type="button"
          className="topbar-search-trigger"
          onClick={() => { setPaletteOpen(true); setPaletteQuery(''); }}
        >
          <Search size={13.5} />
          <span>Quick jump to any module...</span>
          <kbd>Ctrl K</kbd>
        </button>

        {/* Right: Branch Pill + AI Shortcut + Notifications + Account Menu */}
        <div className="topbar-right">
       

          <NavLink
            to="/assistant"
            className={({ isActive }) => `topbar-ai-btn${isActive ? ' active' : ''}`}
            title="Open AI Analytics Assistant"
          >
            <Sparkles size={13.5} />
            <span>Ask AI</span>
          </NavLink>

          {/* Notifications Dropdown */}
          <div ref={notifRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`icon-btn${notifOpen ? ' open' : ''}`}
              title="Notifications"
              onClick={() => { setNotifOpen((prev) => !prev); setMenuOpen(false); }}
            >
              <Bell size={16} />
              {unreadCount > 0 && (
                <span className="notif-dot">{unreadCount > 9 ? '9+' : unreadCount}</span>
              )}
            </button>

            {notifOpen && (
              <div className="topbar-popover notif-popover">
                <div className="popover-header">
                  <strong>Notifications</strong>
                  <span className="badge badge-purple">{unreadCount} unread</span>
                </div>
                <div className="popover-scroll">
                  {notifications.length === 0 ? (
                    <div className="popover-empty">All caught up! No notifications yet.</div>
                  ) : (
                    notifications.slice(0, 10).map((n) => (
                      <div key={n.id} className={`notif-item${n.isRead ? '' : ' unread'}`}>
                        <div className="notif-title">{n.title}</div>
                        <div className="notif-msg">{n.message}</div>
                        <div className="notif-meta">
                          {formatDateTime(n.createdAt)} · {n.channel.replaceAll('_', ' ')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Account Menu Dropdown */}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`user-pill-btn${menuOpen ? ' open' : ''}`}
              onClick={() => { setMenuOpen((prev) => !prev); setNotifOpen(false); }}
              aria-expanded={menuOpen}
            >
              <span className="avatar">{initials}</span>
              <span className="user-pill-name">{shortName}</span>
              <ChevronDown size={13} style={{ opacity: 0.78 }} />
            </button>

            {menuOpen && (
              <div className="topbar-popover account-popover">
                <div className="account-card-head">
                  <div className="account-card-name">{user?.name}</div>
                  <div className="account-card-email">{user?.email}</div>
                  <span className="badge badge-purple" style={{ marginTop: 6 }}>
                    {user?.role} · {user?.subRole}
                  </span>
                </div>

                <div className="popover-divider" />

                <button
                  type="button"
                  className="account-menu-item"
                  onClick={() => { setMenuOpen(false); navigate('/profile'); }}
                >
                  <UserCircle2 size={15} />
                  <span>My Profile</span>
                </button>

                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    className="account-menu-item"
                    onClick={() => { setMenuOpen(false); navigate('/config'); }}
                  >
                    <Settings size={15} />
                    <span>Configuration</span>
                  </button>
                )}

                <div className="popover-divider" />

                <button
                  type="button"
                  className="account-menu-item danger"
                  onClick={handleLogout}
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Shell */}
      <div className="app-shell">
        <aside className="sidebar">
          {sections.map((section) => (
            <div key={section.title} className="sidebar-group">
              <div className="sidebar-group-title">{section.title}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/' || item.to === '/instructor'}
                    className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}

          
        </aside>

        <main className="main-area">{children}</main>
      </div>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => setMobileOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <aside className="mobile-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-drawer-head">
              <NavLink to="/" className="brand" onClick={() => setMobileOpen(false)}>
                <BrandMotionLogo />
                <span className="brand-wordmark">
                  first<span className="brand-gear">gear</span>
                </span>
              </NavLink>
              <button
                type="button"
                className="mobile-drawer-close"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="mobile-drawer-body">
              {sections.map((section) => (
                <div key={section.title} className="sidebar-group">
                  <div className="sidebar-group-title">{section.title}</div>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/' || item.to === '/instructor'}
                        className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                        onClick={() => setMobileOpen(false)}
                      >
                        <Icon size={16} />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="mobile-drawer-foot">
              <div>
                <strong>{user?.name}</strong>
                <span>{user?.role} · {user?.subRole}</span>
              </div>
              <button type="button" className="btn btn-sm" onClick={handleLogout}>
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Quick-Jump Command Palette (Ctrl+K) */}
      {paletteOpen && (
        <div className="cmd-backdrop" onClick={() => setPaletteOpen(false)}>
          <div className="cmd-box" onClick={(e) => e.stopPropagation()}>
            <div className="cmd-input-row">
              <Search size={16} color="#6b7280" />
              <input
                ref={searchInputRef}
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to a page (e.g., Fleet, Finance, Scheduling, AI Assistant)..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && paletteItems[0]) {
                    jumpTo(paletteItems[0].to);
                  }
                }}
              />
              <button type="button" className="cmd-close" onClick={() => setPaletteOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="cmd-list">
              {paletteItems.length === 0 ? (
                <div className="popover-empty">No matching module found.</div>
              ) : (
                paletteItems.map((r) => {
                  const Icon = r.icon;
                  return (
                    <button key={r.to} type="button" className="cmd-item" onClick={() => jumpTo(r.to)}>
                      <span className="cmd-item-left">
                        <Icon size={15} color="#624461" />
                        <span>{r.label}</span>
                      </span>
                      <span className="cmd-item-sec">{r.section}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Hands-Free Driving Voice Assistant ("Hey Gear") */}
      <VoiceAssistant />
    </div>
  );
}
