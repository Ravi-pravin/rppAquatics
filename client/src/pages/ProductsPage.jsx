import { useEffect, useMemo, useState } from 'react';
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
      const inList = categories.some((category) => category.slug === token);
      return !inList;
    });

    if (unresolvedSlugs.length === 0) return undefined;

    let isActive = true;
    const filterKey = filters.category;

    Promise.all(
      unresolvedSlugs.map(async (slug) => {
        try {
          const category = await getCategoryBySlug(slug);
          return { slug, category, error: category ? null : 'The selected category could not be found.' };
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

  const hasActiveFilters = Boolean(
    filters.search || filters.category || filters.featured || filters.inStock || filters.sort !== '-createdAt'
  );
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

  const hasRemovableChips = Boolean(
    selectedCategories.length > 0 || filters.search || filters.featured || filters.inStock
  );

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
        <div className="catalog-filters card">
          <div className="catalog-filters-header">
            <h2>Filter products</h2>
            {hasActiveFilters ? (
              <button type="button" className="text-button" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>

          <div className="catalog-filter-grid">
            <label className="filter-field" htmlFor="product-search">
              <span>Search</span>
              <input
                id="product-search"
                type="search"
                name="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search products"
                autoComplete="off"
              />
            </label>

            <label className="filter-field" htmlFor="product-sort">
              <span>Sort by</span>
              <select
                id="product-sort"
                name="sort"
                value={filters.sort}
                onChange={(event) => updateFilters({ sort: event.target.value })}
              >
                {PRODUCT_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="filter-field" htmlFor="product-featured">
              <span>Featured</span>
              <select
                id="product-featured"
                name="featured"
                value={filters.featured}
                onChange={(event) => updateFilters({ featured: event.target.value })}
              >
                <option value="">All products</option>
                <option value="true">Featured only</option>
              </select>
            </label>

            <label className="filter-field" htmlFor="product-stock">
              <span>Availability</span>
              <select
                id="product-stock"
                name="inStock"
                value={filters.inStock}
                onChange={(event) => updateFilters({ inStock: event.target.value })}
              >
                <option value="">Any availability</option>
                <option value="true">In stock</option>
                <option value="false">Out of stock</option>
              </select>
            </label>
          </div>

          {categories.length > 0 ? (
            <div className="filter-tags-section">
              <span className="filter-tags-label">Category tags (select one or more)</span>
              <div className="filter-tag-group" role="group" aria-label="Category filter tags">
                <button
                  type="button"
                  className={selectedCategories.length === 0 ? 'filter-tag is-selected' : 'filter-tag'}
                  aria-pressed={selectedCategories.length === 0}
                  onClick={() => updateFilters({ category: '' })}
                >
                  All categories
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
              </div>
            </div>
          ) : null}

          {hasRemovableChips ? (
            <div className="active-filter-tags" aria-label="Active filters">
              <span className="active-filter-tags-label">Active tags:</span>
              {selectedCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className="active-filter-chip"
                  onClick={() => toggleCategoryTag(category)}
                  aria-label={`Remove ${category.name} filter`}
                >
                  <span>{category.name}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ))}
              {filters.search ? (
                <button
                  type="button"
                  className="active-filter-chip"
                  onClick={() => {
                    setSearchInput('');
                    updateFilters({ search: '' });
                  }}
                  aria-label="Remove search filter"
                >
                  <span>Search: {filters.search}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ) : null}
              {filters.featured === 'true' ? (
                <button
                  type="button"
                  className="active-filter-chip"
                  onClick={() => updateFilters({ featured: '' })}
                  aria-label="Remove featured filter"
                >
                  <span>Featured only</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ) : null}
              {filters.inStock ? (
                <button
                  type="button"
                  className="active-filter-chip"
                  onClick={() => updateFilters({ inStock: '' })}
                  aria-label="Remove availability filter"
                >
                  <span>{filters.inStock === 'true' ? 'In stock' : 'Out of stock'}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {categoriesError ? <p className="form-message form-message-error">{categoriesError}</p> : null}
          {categoryError ? (
            <p className="form-message form-message-error" role="alert">{categoryError}</p>
          ) : null}
        </div>

        <div className="catalog-results">
          <div className="catalog-results-header">
            <p className="muted" aria-live="polite">
              {isLoading ? 'Loading products...' : productCountLabel}
            </p>
            {selectedCategories.length > 0 ? (
              <p className="catalog-active-filter">
                {selectedCategories.length === 1 ? 'Category: ' : 'Categories: '}
                {selectedCategories.map((category) => category.name).join(', ')}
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
                  ? 'Try adjusting your search or filters to see more results.'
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
