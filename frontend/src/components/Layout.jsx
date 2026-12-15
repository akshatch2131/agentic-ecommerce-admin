import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="layout">
      <header className="mobile-topbar">
        <span className="brand" style={{ marginBottom: 0 }}>
          Agentic E-Com
        </span>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </header>

      <div
        className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`}
        onClick={closeMenu}
      />

      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">Agentic E-Com</div>
        <div className="user-pill">
          <div>{user?.name}</div>
          <span className="badge badge-blue" style={{ marginTop: 4 }}>
            {user?.role}
          </span>
        </div>

        <nav className="nav-links" onClick={closeMenu}>
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Dashboard
          </NavLink>
          <NavLink to="/products" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Products
          </NavLink>
          <NavLink to="/inventory" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Inventory
          </NavLink>
          <NavLink to="/sales" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Sales
          </NavLink>
          <NavLink to="/upload-download" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Upload / Download
          </NavLink>

          <div className="nav-section">Agentic</div>
          <NavLink to="/prompt" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Prompt Console
          </NavLink>
          <NavLink to="/agent-site" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Agent Site
          </NavLink>

          {user?.role === 'admin' && (
            <>
              <div className="nav-section">Admin</div>
              <NavLink to="/users" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Users
              </NavLink>
              <NavLink to="/agent-keys" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Agent Keys
              </NavLink>
              <NavLink to="/audit-logs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Audit Logs
              </NavLink>
            </>
          )}
        </nav>

        <button className="btn-secondary" style={{ marginTop: 16 }} onClick={handleLogout}>
          Sign Out
        </button>
      </aside>

      <main className="main">
        <div className="content-shell">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
