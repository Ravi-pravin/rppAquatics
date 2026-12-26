import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { getCategoryBySlug, listCategories } from '../api/categoryApi.js';
import { listProducts } from '../api/productApi.js';
import PageIntro from '../components/PageIntro.jsx';
import Pagination from '../components/Pagination.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import {
  PRODUCT_SORT_OPTIONS,
  buildProductSearchParams,
  parseCategoryFilterTokens,
  parseProductFilters,
  serializeCategoryFilterTokens,
} from '../utils/catalog.js';

const EMPTY_PRODUCTS = [];
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseProductFilters(searchParams), [searchParams]);
  const categoryTokens = useMemo(
    () => parseCategoryFilterTokens(filters.category),
    [filters.category]
  );

  const [searchInput, setSearchInput] = useState(filters.search);
  const [prevSearch, setPrevSearch] = useState(filters.search);
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [resolvedSlugCategories, setResolvedSlugCategories] = useState({});
  const [categoryLookupError, setCategoryLookupError] = useState(null);
  const [products, setProducts] = useState(EMPTY_PRODUCTS);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef(null);

  useEffect(() => {
    if (!sortMenuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target)) {
        setSortMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sortMenuOpen]);

  const currentSortLabel =
    PRODUCT_SORT_OPTIONS.find((option) => option.value === filters.sort)?.label ||
    PRODUCT_SORT_OPTIONS[0].label;

  useDocumentTitle(`Products | ${APP_NAME}`);

  if (filters.search !== prevSearch) {
    setPrevSearch(filters.search);
    setSearchInput(filters.search);
  }

  useEffect(() => {
    let isActive = true;

    const loadCategories = async () => {
      try {
        const data = await listCategories({ page: 1, limit: 50, sort: 'name' });
        if (isActive) {
          setCategories(Array.isArray(data.categories) ? data.categories : []);
          setCategoriesError('');
        }
      } catch (loadError) {
        if (isActive) {
          setCategoriesError(getApiErrorMessage(loadError, 'Unable to load categories.'));
        }
      } finally {
        if (isActive) setCategoriesLoaded(true);
      }
    };

    loadCategories();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (categoryTokens.length === 0 || !categoriesLoaded) return undefined;

    const unresolvedSlugs = categoryTokens.filter((token) => {
      if (OBJECT_ID_PATTERN.test(token)) return false;
      return !categories.some((category) => category.slug === token);
    });

    if (unresolvedSlugs.length === 0) return undefined;

    let isActive = true;
    const filterKey = filters.category;

    Promise.all(
      unresolvedSlugs.map(async (slug) => {
        try {
          const category = await getCategoryBySlug(slug);
          return {
            slug,
            category,
            error: category ? null : 'The selected category could not be found.',
          };
        } catch (loadError) {
          return {
            slug,
            category: null,
            error: getApiErrorMessage(loadError, 'The selected category could not be found.'),
          };
        }
      })
    ).then((results) => {
      if (!isActive) return;

      const resolvedMap = {};
      let firstError = null;
      for (const item of results) {
        if (item.category) {
          resolvedMap[item.slug] = item.category;
        } else if (!firstError) {
          firstError = item.error;
        }
      }

      if (Object.keys(resolvedMap).length > 0) {
        setResolvedSlugCategories((current) => ({ ...current, ...resolvedMap }));
      }

      setCategoryLookupError(firstError ? { filterKey, message: firstError } : null);
    });

    return () => {
      isActive = false;
    };
  }, [categories, categoriesLoaded, categoryTokens, filters.category]);

  const selectedCategories = useMemo(() => {
    const resolved = [];
    const seenIds = new Set();

    for (const token of categoryTokens) {
      const isObjectId = OBJECT_ID_PATTERN.test(token);
      const found =
        categories.find((category) => (isObjectId ? category.id === token : category.slug === token)) ||
        (!isObjectId ? resolvedSlugCategories[token] : null);

      if (found && !seenIds.has(found.id)) {
        seenIds.add(found.id);
        resolved.push(found);
      }
    }

    return resolved;
  }, [categories, categoryTokens, resolvedSlugCategories]);

  const selectedCategoryIds = useMemo(
    () => new Set(selectedCategories.map((category) => category.id)),
    [selectedCategories]
  );

  const singleSelectedCategory = selectedCategories.length === 1 ? selectedCategories[0] : null;

  const categoryError = useMemo(() => {
    if (categoryTokens.length === 0 || !categoriesLoaded) return '';
    for (const token of categoryTokens) {
      if (OBJECT_ID_PATTERN.test(token)) {
        const exists = categories.some((category) => category.id === token);
        if (!exists) return 'The selected category is no longer available.';
      }
    }
    return categoryLookupError?.filterKey === filters.category
      ? categoryLookupError.message
      : '';
  }, [categories, categoriesLoaded, categoryLookupError, categoryTokens, filters.category]);

  useEffect(() => {
    if (searchInput === filters.search) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      const next = buildProductSearchParams({ ...filters, search: searchInput.trim(), page: 1 });
      setSearchParams(next);
    }, 350);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [filters, searchInput, setSearchParams]);

  useEffect(() => {
    let isActive = true;

    const loadProducts = async () => {
      setIsLoading(true);
      setError('');

      try {
        const data = await listProducts({
          page: filters.page,
          limit: 12,
          search: filters.search || undefined,
          category: filters.category || undefined,
          sort: filters.sort || undefined,
          featured: filters.featured || undefined,
          inStock: filters.inStock || undefined,
        });

        if (!isActive) return;
        setProducts(Array.isArray(data.products) ? data.products : []);
        setPagination(data.pagination ?? null);
      } catch (loadError) {
        if (!isActive) return;
        setProducts([]);
        setPagination(null);
        setError(getApiErrorMessage(loadError, 'Unable to load products. Please try again.'));
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    loadProducts();

    return () => {
      isActive = false;
    };
  }, [filters]);

  const categoryNameById = useMemo(
    () =>
      categories.reduce((map, category) => {
        map[category.id] = category.name;
        return map;
      }, {}),
    [categories]
  );

  const activeFilterCount =
    selectedCategories.length +
    (filters.search ? 1 : 0) +
    (filters.featured === 'true' ? 1 : 0) +
    (filters.inStock ? 1 : 0) +
    (filters.sort !== '-createdAt' ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || Boolean(filters.category);
  const productCount = pagination?.total ?? products.length;
  const productCountLabel = `${productCount} product${productCount === 1 ? '' : 's'} found`;

  const updateFilters = (patch) => {
    const next = buildProductSearchParams({ ...filters, ...patch, page: 1 });
    setSearchParams(next);
  };

  const toggleCategoryTag = (category) => {
    const isCurrentlySelected = selectedCategoryIds.has(category.id);
    const nextSlugs = isCurrentlySelected
      ? selectedCategories
          .filter((item) => item.id !== category.id)
          .map((item) => item.slug)
      : [...selectedCategories.map((item) => item.slug), category.slug];

    updateFilters({ category: serializeCategoryFilterTokens(nextSlugs) });
  };

  const handlePageChange = (page) => {
    const next = buildProductSearchParams({ ...filters, page });
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  };

  return (
    <div className="container">
      {singleSelectedCategory ? (
        <nav className="catalog-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/products">Categories</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{singleSelectedCategory.name}</span>
        </nav>
      ) : null}
      <PageIntro
        eyebrow="Catalog"
        title={singleSelectedCategory?.name || 'Products'}
        description={
          singleSelectedCategory?.description ||
          'Explore aquatic plants, supplies, and essentials for a thriving tank.'
        }
      />

      <section className="catalog-layout" aria-label="Product catalog">
        <div className="filter-bar" aria-label="Product filters">
          <div className="filter-bar-top">
            <label className="filter-search-pill" htmlFor="product-search">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <span className="sr-only">Search products</span>
              <input
                id="product-search"
                type="search"
                name="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search fish, plants, shrimp, food, accessories..."
                autoComplete="off"
              />
              {searchInput ? (
                <button
                  type="button"
                  className="filter-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput('');
                    updateFilters({ search: '' });
                  }}
                >
                  &times;
                </button>
              ) : null}
            </label>

            <div className="filter-bar-actions">
              <div className="filter-sort-dropdown" ref={sortMenuRef}>
                <button
                  type="button"
                  className={
                    sortMenuOpen ? 'filter-sort-pill is-open' : 'filter-sort-pill'
                  }
                  aria-haspopup="listbox"
                  aria-expanded={sortMenuOpen}
                  aria-label={`Sort products: ${currentSortLabel}`}
                  onClick={() => setSortMenuOpen((open) => !open)}
                >
                  <span className="filter-sort-label">Sort:</span>
                  <span className="filter-sort-value">{currentSortLabel}</span>
                  <svg
                    className="filter-sort-chevron"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {sortMenuOpen ? (
                  <ul
                    className="filter-sort-menu"
                    role="listbox"
                    aria-label="Sort products by"
                  >
                    {PRODUCT_SORT_OPTIONS.map((option) => {
                      const isSelected = option.value === filters.sort;
                      return (
                        <li key={option.value} role="option" aria-selected={isSelected}>
                          <button
                            type="button"
                            className={
                              isSelected
                                ? 'filter-sort-option is-selected'
                                : 'filter-sort-option'
                            }
                            onClick={() => {
                              updateFilters({ sort: option.value });
                              setSortMenuOpen(false);
                            }}
                          >
                            <span>{option.label}</span>
                            {isSelected ? (
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M20 6 9 17l-5-5" />
                              </svg>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>

              <button
                type="button"
                className="button button-secondary filter-clear-btn"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
              >
                {activeFilterCount > 0 ? `Clear filters (${activeFilterCount})` : 'Clear filters'}
              </button>
            </div>
          </div>

          <div className="filter-tag-rail" role="group" aria-label="Filter tags">
            <button
              type="button"
              className={selectedCategories.length === 0 ? 'filter-tag is-selected' : 'filter-tag'}
              aria-pressed={selectedCategories.length === 0}
              onClick={() => updateFilters({ category: '' })}
            >
              All
            </button>

            {categories.map((category) => {
              const isSelected = selectedCategoryIds.has(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  className={isSelected ? 'filter-tag is-selected' : 'filter-tag'}
                  aria-pressed={isSelected}
                  onClick={() => toggleCategoryTag(category)}
                >
                  <span>{category.name}</span>
                  <span className="filter-tag-indicator" aria-hidden="true">
                    {isSelected ? '×' : '+'}
                  </span>
                </button>
              );
            })}

            <span className="filter-tag-divider" aria-hidden="true" />

            <button
              type="button"
              className={filters.featured === 'true' ? 'filter-tag is-selected' : 'filter-tag'}
              aria-pressed={filters.featured === 'true'}
              onClick={() =>
                updateFilters({ featured: filters.featured === 'true' ? '' : 'true' })
              }
            >
              <span>Featured</span>
              <span className="filter-tag-indicator" aria-hidden="true">
                {filters.featured === 'true' ? '×' : '+'}
              </span>
            </button>

            <button
              type="button"
              className={filters.inStock === 'true' ? 'filter-tag is-selected' : 'filter-tag'}
              aria-pressed={filters.inStock === 'true'}
              onClick={() =>
                updateFilters({ inStock: filters.inStock === 'true' ? '' : 'true' })
              }
            >
              <span>In stock</span>
              <span className="filter-tag-indicator" aria-hidden="true">
                {filters.inStock === 'true' ? '×' : '+'}
              </span>
            </button>
          </div>

          {categoriesError ? (
            <p className="form-message form-message-error">{categoriesError}</p>
          ) : null}
          {categoryError ? (
            <p className="form-message form-message-error" role="alert">
              {categoryError}
            </p>
          ) : null}
        </div>

        <div className="catalog-results">
          <div className="catalog-results-header">
            <p className="muted" aria-live="polite">
              {isLoading ? 'Loading products...' : productCountLabel}
            </p>
            {selectedCategories.length > 0 ? (
              <p className="catalog-active-filter">
                {selectedCategories.map((category) => category.name).join(' · ')}
              </p>
            ) : null}
          </div>

          {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}

          {isLoading ? (
            <div className="card catalog-state" role="status" aria-live="polite">
              <p>Loading products...</p>
            </div>
          ) : null}

          {!isLoading && !error && products.length === 0 ? (
            <div className="card catalog-state">
              <h2>No products found</h2>
              <p className="muted">
                {hasActiveFilters
                  ? 'Try adjusting your search or filter tags to see more results.'
                  : 'Products will appear here once they are available.'}
              </p>
              {hasActiveFilters ? (
                <button type="button" className="button button-secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>
          ) : null}

          {!isLoading && !error && products.length > 0 ? (
            <>
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    categoryName={categoryNameById[product.category] || null}
                  />
                ))}
              </div>
              <Pagination pagination={pagination} onPageChange={handlePageChange} />
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}
