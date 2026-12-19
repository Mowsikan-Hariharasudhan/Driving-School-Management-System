import { NavLink, useNavigate } from 'react-router-dom';
import { Grid, UserPlus, Users, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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
      <header className="topbar">
        <div className="topbar-left">
          <NavLink to="/" className="brand">
            <span className="brand-mark">
              <Grid size={15} />
            </span>
            <span>firstgear</span>
          </NavLink>

          <nav className="top-nav">
            <NavLink to="/" end>Create Learner</NavLink>
            <NavLink to="/users">Other Users</NavLink>
          </nav>
        </div>

        <div className="topbar-right">
          <span className="topbar-company">FirstGear (Pune)</span>
          <div className="user-pill">
            <span className="avatar">{initials}</span>
            <span>{user?.name}</span>
          </div>
          <button className="icon-btn" onClick={handleLogout} title="Sign Out">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <div className="app-shell">
        <aside className="sidebar">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
          >
            <UserPlus size={16} />
            <span>Create Learner</span>
          </NavLink>
          <NavLink
            to="/users"
            className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
          >
            <Users size={16} />
            <span>Other Users</span>
          </NavLink>

          <div className="sidebar-role-tag">
            <div>
              <strong>{user?.role}</strong>
              {user?.subRole ? ` · ${user.subRole}` : ''}
            </div>
            <div style={{ marginTop: 2 }}>{user?.email}</div>
          </div>
        </aside>

        <main className="main-area">{children}</main>
      </div>
    </div>
  );
}
