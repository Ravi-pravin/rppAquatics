import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';

export default function Footer() {
  const { appName, tagline, navLinks } = useApp();
  const { isAuthenticated } = useAuth();

  const visibleLinks = navLinks.filter((link) => {
    if (link.visibility === 'auth') return isAuthenticated;
    if (link.visibility === 'guest') return !isAuthenticated;
    return true;
  });

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>{appName}</strong>
          <p>{tagline}</p>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          {visibleLinks.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}