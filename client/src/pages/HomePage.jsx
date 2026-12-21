import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { listCategories } from '../api/categoryApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { resolveImageUrl } from '../utils/imageUrl.js';

export default function HomePage() {
  const { appName, tagline } = useApp();
  const { isAuthenticated, user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');

  useDocumentTitle(appName);

  const greeting = user?.name?.trim().split(/\s+/)[0];

  useEffect(() => {
    let isActive = true;

    listCategories({ page: 1, limit: 50, sort: 'name' })
      .then((data) => {
        if (isActive) {
          setCategories(Array.isArray(data.categories) ? data.categories : []);
          setCategoriesError('');
        }
      })
      .catch((loadError) => {
        if (isActive) {
          setCategories([]);
          setCategoriesError(getApiErrorMessage(loadError, 'Unable to load categories.'));
        }
      })
      .finally(() => {
        if (isActive) setCategoriesLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  return (
    <div className="container">
      <section className="hero-card" aria-labelledby="home-title">
        <p className="eyebrow">Aquatic plants & supplies</p>
        <h1 id="home-title">
          {appName}: {tagline}
        </h1>
        <p>
          {isAuthenticated
            ? `Welcome back${greeting ? `, ${greeting}` : ''}. Discover healthy plants and essentials for your next aquascape.`
            : 'Discover healthy aquatic plants and essentials for a thriving tank. Browse the catalog and manage your account with ease.'}
        </p>
        <div className="hero-actions">
          <Link className="button button-primary" to="/products">
            Browse products
          </Link>
          {isAuthenticated ? (
            <Link className="button button-secondary" to="/account">
              View account
            </Link>
          ) : (
            <Link className="button button-secondary" to="/register">
              Create an account
            </Link>
          )}
        </div>
      </section>

      <section className="feature-grid" aria-label="Highlights">
        <article>
          <h2>Catalog</h2>
          <p>Browse products by category, search by name, and find what your tank needs.</p>
        </article>
        <article>
          <h2>Account</h2>
          <p>Sign in securely to manage your RPP Aquatics profile and session.</p>
        </article>
        <article>
          <h2>Growing selection</h2>
          <p>New aquatic plants and supplies are added as the store expands.</p>
        </article>
      </section>

      <section className="home-categories" aria-labelledby="category-heading">
        <div className="home-section-heading">
          <div>
            <p className="eyebrow">Shop by category</p>
            <h2 id="category-heading">Aquarium categories</h2>
          </div>
          <Link className="text-button" to="/products">View all products</Link>
        </div>

        {categoriesLoading ? (
          <p className="card catalog-state" role="status">Loading categories...</p>
        ) : null}
        {categoriesError ? (
          <p className="form-message form-message-error" role="alert">{categoriesError}</p>
        ) : null}
        {!categoriesLoading && !categoriesError && categories.length === 0 ? (
          <p className="muted">No categories are available yet.</p>
        ) : null}
        {!categoriesLoading && !categoriesError && categories.length > 0 ? (
          <div className="category-grid">
            {categories.map((category) => (
              <Link
                className="category-card"
                key={category.id}
                to={`/products?category=${encodeURIComponent(category.slug)}`}
                aria-label={`Browse ${category.name}`}
              >
                {category.image?.url ? (
                  <img src={resolveImageUrl(category.image.url)} alt={category.image.altText || category.name} loading="lazy" />
                ) : (
                  <div className="category-image-placeholder" aria-hidden="true">RPP</div>
                )}
                <div>
                  <h3>{category.name}</h3>
                  {category.description ? <p>{category.description}</p> : null}
                  <span className="category-card-action">Browse category</span>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}