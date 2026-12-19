import { NavLink } from 'react-router-dom';
import { Grid, UserPlus, Users } from 'lucide-react';

export default function Layout({ children }) {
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
        </aside>

        <main className="main-area">{children}</main>
      </div>
    </div>
  );
}
