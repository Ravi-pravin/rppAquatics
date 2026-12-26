import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useCart } from '../hooks/useCart.js';
import { useAuth } from '../hooks/useAuth.js';
import { filterNavLinks } from '../utils/constants.js';
import { resolveSiteImageUrl, SITE_IMAGE_PATHS } from '../utils/imageUrl.js';
import ProfileAvatar from './ProfileAvatar.jsx';

export default function Header() {
  const { appName, tagline, navLinks } = useApp();
  const { isAuthenticated, user } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);

  const visibleLinks = filterNavLinks(navLinks, { isAuthenticated, user });
  const profileLabel = user?.name ? `${user.name} profile` : 'Profile';
  const logoUrl = resolveSiteImageUrl(SITE_IMAGE_PATHS.logo);
  const showLogoImage = Boolean(logoUrl && !logoFailed);

  useEffect(() => {
    if (!menuOpen && !searchOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen, searchOpen]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : '/products');
    setSearchOpen(false);
    setMenuOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container nav-bar">
        <NavLink
          className="brand"
          to="/"
          aria-label={`${appName} home`}
          onClick={() => setMenuOpen(false)}
        >
          {showLogoImage ? (
            <img
              src={logoUrl}
              alt={`${appName} logo`}
              className="brand-logo"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <span className="brand-mark" aria-hidden="true">
              R
            </span>
          )}
          <span className="brand-text">
            <strong className="brand-name">{appName}</strong>
            <small className="brand-tagline">{tagline}</small>
          </span>
        </NavLink>

        <button
          className="nav-toggle"
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-controls="primary-nav-drawer"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </svg>
          )}
        </button>

        <div className={menuOpen ? 'nav-menu is-open' : 'nav-menu'} id="primary-nav-drawer">
          <div className="nav-drawer-header">
            <span className="nav-drawer-title">Menu</span>
            <button
              className="nav-close"
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMenuOpen(false)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          <nav className="nav-links" aria-label="Primary navigation">
            {visibleLinks.map((link) =>
              link.to === '/account' ? (
                <NavLink
                  key={link.to}
                  to={link.to}
                  aria-label={profileLabel}
                  title={user?.name ? `${user.name} — Profile` : 'Profile'}
                  className={({ isActive }) =>
                    isActive ? 'nav-profile-link is-active' : 'nav-profile-link'
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <ProfileAvatar avatarUrl={user?.avatarUrl} name={user?.name} size="sm" />
                  <span className="nav-profile-mobile-label">Profile</span>
                </NavLink>
              ) : (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  className={({ isActive }) => (isActive ? 'nav-link is-active' : 'nav-link')}
                  onClick={() => setMenuOpen(false)}
                >
                  <span>{link.label}</span>
                  {link.to === '/cart' && itemCount > 0 ? (
                    <span className="nav-badge" aria-label={`${itemCount} in cart`}>
                      {itemCount}
                    </span>
                  ) : null}
                </NavLink>
              )
            )}
          </nav>

          <button
            className="nav-search-toggle"
            type="button"
            aria-label="Search products"
            aria-expanded={searchOpen}
            aria-controls="nav-search-bar"
            onClick={() => setSearchOpen((open) => !open)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span>Search</span>
          </button>
        </div>
      </div>

      {searchOpen ? (
        <div className="nav-search-bar" id="nav-search-bar">
          <form className="container nav-search-form" role="search" onSubmit={handleSearchSubmit}>
            <label className="nav-search-field" htmlFor="header-product-search">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <span className="sr-only">Search products</span>
              <input
                id="header-product-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search fish, plants, food, accessories..."
                autoComplete="off"
                autoFocus
              />
            </label>
            <button className="button button-primary" type="submit">
              Search
            </button>
          </form>
        </div>
      ) : null}
    </header>
  );
}
