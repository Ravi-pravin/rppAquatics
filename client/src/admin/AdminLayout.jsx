import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import './admin.css';

const ADMIN_LINKS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/stock-purchases', label: 'Stock purchases' },
  { to: '/admin/categories', label: 'Categories' },
  { to: '/admin/orders', label: 'Orders' },
];

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <p className="eyebrow">RPP Aquatics</p>
          <h1>Administration</h1>
        </div>
        <div className="admin-header-user">
          <span>{user?.name || 'Administrator'}</span>
          <span className="admin-role-badge">Admin</span>
        </div>
      </header>
      <div className="admin-frame">
        <aside className="admin-sidebar" aria-label="Administration navigation">
          <nav>
            {ADMIN_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  isActive ? 'admin-nav-link is-active' : 'admin-nav-link'
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <section className="admin-main" aria-label="Administration content">
          <Outlet />
        </section>
      </div>
    </div>
  );
}
