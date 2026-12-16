import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export default function HomePage() {
  const { appName, tagline } = useApp();
  const { isAuthenticated, user } = useAuth();

  useDocumentTitle(appName);

  const greeting = user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="container">
      <section className="hero-card" aria-labelledby="home-title">
        <p className="eyebrow">React migration foundation</p>
        <h1 id="home-title">
          {appName}: {tagline}
        </h1>
        <p>
          {isAuthenticated
            ? `Welcome back${greeting ? `, ${greeting}` : ''}. Your account session is active.`
            : 'A clean React shell is now in place. The original static storefront remains untouched while its sections are migrated gradually.'}
        </p>
        <div className="hero-actions">
          {isAuthenticated ? (
            <Link className="button button-primary" to="/account">
              View account
            </Link>
          ) : (
            <>
              <Link className="button button-primary" to="/login">
                Log in
              </Link>
              <Link className="button button-secondary" to="/register">
                Create an account
              </Link>
            </>
          )}
        </div>
      </section>

      <section className="feature-grid" aria-label="Migration areas">
        <article>
          <h2>Storefront</h2>
          <p>Product and category sections can be moved into reusable React pages.</p>
        </article>
        <article>
          <h2>Account</h2>
          <p>Authentication is connected to the existing RPP Aquatics API.</p>
        </article>
        <article>
          <h2>Design system</h2>
          <p>Shared layout, navigation, and styling are ready for gradual expansion.</p>
        </article>
      </section>
    </div>
  );
}
