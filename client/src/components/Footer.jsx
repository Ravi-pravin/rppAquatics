import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';
import { filterNavLinks } from '../utils/constants.js';
import { resolveSiteImageUrl, SITE_IMAGE_PATHS } from '../utils/imageUrl.js';

export default function Footer() {
  const { appName, tagline, navLinks } = useApp();
  const { isAuthenticated, user } = useAuth();
  const [logoFailed, setLogoFailed] = useState(false);

  const visibleLinks = filterNavLinks(navLinks, { isAuthenticated, user });
  const logoUrl = resolveSiteImageUrl(SITE_IMAGE_PATHS.logo);
  const showLogoImage = Boolean(logoUrl && !logoFailed);

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <div className="footer-brand-row">
            {showLogoImage ? (
              <img
                src={logoUrl}
                alt={`${appName} logo`}
                className="footer-logo"
                loading="lazy"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <span className="footer-brand-mark" aria-hidden="true">
                R
              </span>
            )}
            <div>
              <p className="footer-name">{appName}</p>
              <p className="footer-tagline">{tagline}</p>
            </div>
          </div>
          <p className="footer-about">
            Your trusted destination for aquarium fish, live plants, and aquascaping essentials.
          </p>
        </div>

        <div>
          <h3 className="footer-heading">Quick Links</h3>
          <nav className="footer-links" aria-label="Footer navigation">
            {visibleLinks.map((link) => (
              <Link key={link.to} to={link.to}>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div>
          <h3 className="footer-heading">Explore</h3>
          <div className="footer-links">
            <Link to="/products">All Products</Link>
            <Link to="/products?featured=true">Featured Picks</Link>
            <a href="/#categories">Shop by Category</a>
            <a href="/#about">About Us</a>
            <a href="/#contact">Contact Us</a>
          </div>
        </div>

        <div>
          <h3 className="footer-heading">Visit</h3>
          <div className="footer-contact-list">
            <a className="footer-contact-line" href="tel:8098290455">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span>8098290455</span>
            </a>
            <a
              className="footer-contact-line"
              href="https://wa.me/918098290455"
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
              <span>WhatsApp: 8098290455</span>
            </a>
            <a className="footer-contact-line" href="mailto:pravinravi.p03@gmail.com">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width="20" height="16" x="2" y="4" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
              <span>pravinravi.p03@gmail.com</span>
            </a>
            <a
              className="footer-contact-line"
              href="https://www.instagram.com/the_fish_luvr/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>@the_fish_luvr</span>
            </a>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <p className="footer-copyright">
            Copyright &copy; {new Date().getFullYear()} {appName}. All rights reserved.
          </p>
          <a className="back-to-top" href="#top">
            <span>Back to top</span>
            <span aria-hidden="true">&uarr;</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
