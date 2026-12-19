import { NavLink } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useCart } from '../hooks/useCart.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { useAuth } from '../hooks/useAuth.js';

export default function Header() {
  const { appName, tagline, navLinks } = useApp();
  const { isAuthenticated, user } = useAuth();
  const { itemCount } = useCart();
  const { itemCount: wishlistCount } = useWishlist();

  const visibleLinks = navLinks.filter((link) => {
    if (link.visibility === 'auth') return isAuthenticated;
    if (link.visibility === 'guest') return !isAuthenticated;
    if (link.visibility === 'admin') return user?.role === 'admin';
    if (link.visibility === 'customer') return isAuthenticated && user?.role === 'customer';
    return true;
  });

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
              end={link.to === '/'}
              className={({ isActive }) => (isActive ? 'nav-link is-active' : 'nav-link')}
            >
              {link.to === '/account' && firstName
                ? firstName
                : link.to === '/cart' && itemCount > 0
                  ? `${link.label} (${itemCount})`
                  : link.to === '/wishlist' && wishlistCount > 0
                    ? `${link.label} (${wishlistCount})`
                  : link.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}