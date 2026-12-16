import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';

export default function Footer() {
  const { appName, tagline, navLinks } = useApp();

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <strong>{appName}</strong>
          <p>{tagline}</p>
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          {navLinks.map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
