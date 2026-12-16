import { NavLink } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';

export default function Header() {
  const { appName, tagline, navLinks } = useApp();
  const { isAuthenticated, user } = useAuth();

  const visibleLinks = isAuthenticated
    ? navLinks.filter((link) => link.to === '/account')
    : navLinks.filter((link) => link.to !== '/account');

  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <header className="site-header">
      <div className="container nav-bar">
        <NavLink className="brand" to="/" aria-label={`${appName} home`}>
          <span className="brand-mark" aria-hidden="true">
            R
          </span>
          <span className="brand-text">
            <strong>{appName}</strong>
            <small>{tagline}</small>
          </span>
        </NavLink>

        <nav className="nav-links" aria-label="Primary navigation">
          {visibleLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? 'nav-link is-active' : 'nav-link')}
            >
              {link.to === '/account' && firstName ? firstName : link.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}
