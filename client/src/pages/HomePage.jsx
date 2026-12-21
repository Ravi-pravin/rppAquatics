import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listCategories } from '../api/categoryApi.js';
import { listProducts } from '../api/productApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import ProductCard from '../components/ProductCard.jsx';
import { useApp } from '../hooks/useApp.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import {
  resolveImageUrl,
  resolveSiteImageUrl,
  SITE_IMAGE_PATHS,
} from '../utils/imageUrl.js';

export default function HomePage() {
  const { appName } = useApp();
  const { isAuthenticated, user } = useAuth();

  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');

  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);

  const [heroFailed, setHeroFailed] = useState(false);
  const [inspirationFailed, setInspirationFailed] = useState(false);

  useDocumentTitle(`${appName} | Aquarium Fish, Plants & Supplies`);

  const greeting = user?.name?.trim().split(/\s+/)[0];
  const heroUrl = resolveSiteImageUrl(SITE_IMAGE_PATHS.hero);
  const inspirationUrl = resolveSiteImageUrl(SITE_IMAGE_PATHS.inspiration);
  const showHeroImage = Boolean(heroUrl && !heroFailed);
  const showInspirationImage = Boolean(inspirationUrl && !inspirationFailed);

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

    listProducts({ page: 1, limit: 4, featured: 'true' })
      .then((data) => {
        if (isActive) {
          setFeaturedProducts(Array.isArray(data.products) ? data.products : []);
        }
      })
      .catch(() => {
        if (isActive) {
          setFeaturedProducts([]);
        }
      })
      .finally(() => {
        if (isActive) setFeaturedLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const categoryNameById = useMemo(
    () =>
      categories.reduce((map, category) => {
        map[category.id] = category.name;
        return map;
      }, {}),
    [categories]
  );

  return (
    <div className="home-page">
      {/* ================= HERO ================= */}
      <section className="hero" aria-labelledby="home-title">
        {showHeroImage ? (
          <div className="hero-media" aria-hidden="true">
            <img
              src={heroUrl}
              alt=""
              className="hero-image"
              fetchPriority="high"
              decoding="async"
              onError={() => setHeroFailed(true)}
            />
            <div className="hero-overlay" />
          </div>
        ) : null}

        <div className="container">
          <div className="hero-content">
            <p className="eyebrow hero-eyebrow">
              {isAuthenticated && greeting ? `Welcome back, ${greeting}` : appName}
            </p>
            <h1 className="hero-title" id="home-title">
              Bring the beauty of <span className="hero-title-accent">nature</span> home.
            </h1>
            <p className="hero-subtitle">
              Your trusted destination for aquarium fish, live plants, and aquascaping essentials
              &mdash; thoughtfully chosen for healthy, vibrant tanks.
            </p>

            <div className="hero-actions">
              <a className="button button-primary" href="#categories">
                Shop by Category
              </a>
              <Link className="button button-hero-secondary" to="/products">
                Browse Products
              </Link>
            </div>

            <div className="hero-highlights" aria-label="Store highlights">
              <div className="hero-highlight">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
                <span>Live plants &amp; aquascapes</span>
              </div>
              <div className="hero-highlight">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z" />
                  <path d="M18 12v.5" />
                  <path d="M2 8.5 6.5 12 2 15.5v-7Z" />
                </svg>
                <span>Fish, shrimp &amp; snails</span>
              </div>
              <div className="hero-highlight">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                </svg>
                <span>Care essentials &amp; supplies</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= TRUST BAR ================= */}
      <section className="trust-bar" aria-label="Store values">
        <div className="container trust-bar-inner">
          <div className="trust-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 20h10" />
              <path d="M10 20c5.5-2.5.8-6.4 3-10" />
              <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
              <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
            </svg>
            <span>Curated for healthy aquariums</span>
          </div>
          <div className="trust-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
            <span>Friendly guidance for hobbyists</span>
          </div>
          <div className="trust-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m7.5 4.27 9 5.15" />
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
            <span>Fish, plants &amp; supplies in one place</span>
          </div>
        </div>
      </section>

      {/* ================= CATEGORIES ================= */}
      <section className="section section-soft" id="categories" aria-labelledby="categories-heading">
        <div className="container">
          <div className="section-header section-header-center">
            <p className="eyebrow">Shop by Category</p>
            <h2 className="section-title" id="categories-heading">
              Everything your aquarium needs
            </h2>
            <p className="section-lead">
              Explore our range of livestock, live plants, and everyday essentials for freshwater
              aquariums.
            </p>
          </div>

          {categoriesLoading ? (
            <p className="card catalog-state" role="status">
              Loading categories...
            </p>
          ) : null}
          {categoriesError ? (
            <p className="form-message form-message-error" role="alert">
              {categoriesError}
            </p>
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
                  <div className="category-media">
                    {category.image?.url ? (
                      <img
                        src={resolveImageUrl(category.image.url)}
                        alt={category.image.altText || category.name}
                        loading="lazy"
                      />
                    ) : (
                      <div className="category-image-placeholder" aria-hidden="true">
                        RPP
                      </div>
                    )}
                  </div>
                  <div className="category-body">
                    <h3>{category.name}</h3>
                    {category.description ? <p>{category.description}</p> : null}
                    <span className="category-card-action">
                      Explore <span aria-hidden="true">&rarr;</span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* ================= FEATURED PICKS ================= */}
      <section className="section section-white" id="featured" aria-labelledby="featured-heading">
        <div className="container">
          <div className="section-header section-header-row">
            <div>
              <p className="eyebrow">Featured Picks</p>
              <h2 className="section-title" id="featured-heading">
                A glimpse of the collection
              </h2>
              <p className="section-lead">
                A few favourites from across our aquarium range. Browse the full catalog to see
                current stock and place an order.
              </p>
            </div>
            <Link className="button button-secondary" to="/products">
              View all products
            </Link>
          </div>

          {featuredLoading ? (
            <p className="card catalog-state" role="status">
              Loading featured picks...
            </p>
          ) : null}
          {!featuredLoading && featuredProducts.length === 0 ? (
            <div className="card catalog-state">
              <p className="muted">
                Featured products will appear here as they are highlighted in the catalog.
              </p>
              <Link className="button button-primary" to="/products">
                Explore catalog
              </Link>
            </div>
          ) : null}
          {!featuredLoading && featuredProducts.length > 0 ? (
            <div className="product-grid">
              {featuredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryName={categoryNameById[product.category] || null}
                />
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* ================= WHY CHOOSE US ================= */}
      <section className="section section-deep" aria-labelledby="why-heading">
        <div className="container">
          <div className="section-header section-header-center">
            <p className="eyebrow">Why Choose RPP Aquatics</p>
            <h2 className="section-title" id="why-heading">
              A calmer, healthier aquarium starts here
            </h2>
            <p className="section-lead">
              We focus on the essentials that matter to aquarium lovers &mdash; from livestock and
              plants to the supplies that keep your tank thriving.
            </p>
          </div>

          <div className="benefits-grid">
            <article className="benefit-card">
              <div className="benefit-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
              </div>
              <h3 className="benefit-title">Nature-Inspired Selection</h3>
              <p className="benefit-text">
                Live plants, fish, and aquascaping essentials chosen to help you build beautiful,
                natural-looking tanks.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z" />
                  <path d="M18 12v.5" />
                  <path d="M2 8.5 6.5 12 2 15.5v-7Z" />
                </svg>
              </div>
              <h3 className="benefit-title">Livestock &amp; Essentials</h3>
              <p className="benefit-text">
                From fish and shrimp to food and accessories, find the key pieces for your aquarium
                in one place.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
              </div>
              <h3 className="benefit-title">Friendly for Hobbyists</h3>
              <p className="benefit-text">
                Whether you&apos;re starting out or growing your collection, we aim to make aquarium
                keeping approachable.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
                  <path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
                  <path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
                </svg>
              </div>
              <h3 className="benefit-title">Built Around the Hobby</h3>
              <p className="benefit-text">
                RPP Aquatics is dedicated to the aquarium community, with a focus on healthy tanks
                and happy aquatic life.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* ================= AQUASCAPING INSPIRATION ================= */}
      <section className="section section-white inspiration" aria-labelledby="inspiration-heading">
        <div className="container inspiration-layout">
          <div className="inspiration-media">
            {showInspirationImage ? (
              <img
                src={inspirationUrl}
                alt="Aquatic plant with broad green leaves"
                loading="lazy"
                onError={() => setInspirationFailed(true)}
              />
            ) : (
              <div className="inspiration-fallback" aria-hidden="true">
                <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
                <strong>Nature in every tank</strong>
                <span>Lush live plants &amp; calm freshwater habitats</span>
              </div>
            )}
          </div>

          <div className="inspiration-content">
            <p className="eyebrow">Aquascaping Inspiration</p>
            <h2 className="section-title" id="inspiration-heading">
              Create an underwater world of your own
            </h2>
            <p className="section-lead">
              A planted aquarium is more than a tank &mdash; it&apos;s a living landscape. Combine
              lush plants, natural textures, and the right companions to create a peaceful
              aquascape you&apos;ll love coming home to.
            </p>
            <ul className="inspiration-list">
              <li>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>Choose plants that suit your tank and lighting.</span>
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>Add character with shrimp, snails, and vibrant fish.</span>
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span>Keep it thriving with the right food and care essentials.</span>
              </li>
            </ul>
            <a className="button button-primary" href="#categories">
              Browse Categories
            </a>
          </div>
        </div>
      </section>

      {/* ================= ABOUT + CONTACT ================= */}
      <section className="section section-soft" id="about" aria-labelledby="about-heading">
        <div className="container about-contact-layout">
          <div className="about-card">
            <p className="eyebrow">About RPP Aquatics</p>
            <h2 className="section-title section-title-sm" id="about-heading">
              Passionate about aquariums, plants, and aquatic life
            </h2>
            <p className="about-text">
              RPP Aquatics is your local destination for aquarium fish, live plants, and aquarium
              supplies. We love the art of aquascaping and the joy of keeping healthy aquatic life.
            </p>
            <p className="about-text">
              Whether you&apos;re setting up your first tank or adding to a growing collection,
              we&apos;re here to help you find the right fish, plants, and essentials for your
              aquarium.
            </p>
            <div className="about-stats" aria-label="What we offer">
              <div className="about-stat">
                <span className="about-stat-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z" />
                    <path d="M2 8.5 6.5 12 2 15.5v-7Z" />
                  </svg>
                </span>
                <span className="about-stat-label">Fish &amp; livestock</span>
              </div>
              <div className="about-stat">
                <span className="about-stat-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 20h10" />
                    <path d="M10 20c5.5-2.5.8-6.4 3-10" />
                    <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
                    <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
                  </svg>
                </span>
                <span className="about-stat-label">Live plants</span>
              </div>
              <div className="about-stat">
                <span className="about-stat-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                  </svg>
                </span>
                <span className="about-stat-label">Supplies &amp; care</span>
              </div>
            </div>
          </div>

          <div className="contact-card" id="contact" aria-labelledby="contact-heading">
            <p className="eyebrow">Contact Us</p>
            <h2 className="section-title section-title-sm" id="contact-heading">
              Let&apos;s talk aquariums
            </h2>
            <p className="about-text">
              Have a question or looking for something specific? Reach out to us through any of the
              channels below.
            </p>

            <div className="contact-list">
              <a
                className="contact-item"
                href="https://wa.me/918098290455"
                target="_blank"
                rel="noopener noreferrer"
              >
                <div className="contact-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                </div>
                <div>
                  <h3 className="contact-label">WhatsApp</h3>
                  <p className="contact-value">8098290455</p>
                </div>
              </a>

              <a className="contact-item" href="mailto:pravinravi.p03@gmail.com">
                <div className="contact-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="20" height="16" x="2" y="4" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                </div>
                <div>
                  <h3 className="contact-label">Email</h3>
                  <p className="contact-value">pravinravi.p03@gmail.com</p>
                </div>
              </a>

              <a className="contact-item" href="tel:8098290455">
                <div className="contact-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </div>
                <div>
                  <h3 className="contact-label">Phone</h3>
                  <p className="contact-value">8098290455</p>
                </div>
              </a>

              <a
                className="contact-item"
                href="https://www.instagram.com/the_fish_luvr/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <div className="contact-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </div>
                <div>
                  <h3 className="contact-label">Instagram</h3>
                  <p className="contact-value">@the_fish_luvr</p>
                </div>
              </a>
            </div>

            <p className="contact-note">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
              <span>Product availability and details can be confirmed directly with us.</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
