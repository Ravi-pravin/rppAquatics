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
  parseProductFilters,
} from '../utils/catalog.js';

const EMPTY_PRODUCTS = [];

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseProductFilters(searchParams), [searchParams]);

  const [searchInput, setSearchInput] = useState(filters.search);
  const [prevSearch, setPrevSearch] = useState(filters.search);
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [resolvedSlugCategory, setResolvedSlugCategory] = useState(null);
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
    if (!filters.category || !categoriesLoaded) return undefined;

    let isActive = true;
    const rawCategory = filters.category;
    const objectIdCategory = /^[0-9a-fA-F]{24}$/.test(rawCategory);
    const categoryFromList = categories.find((category) =>
      objectIdCategory ? category.id === rawCategory : category.slug === rawCategory
    );

    if (categoryFromList || objectIdCategory) return undefined;

    getCategoryBySlug(rawCategory)
      .then((category) => {
        if (!isActive) return;
        if (category) {
          setResolvedSlugCategory({ identifier: rawCategory, category });
          setCategoryLookupError(null);
        } else {
          setResolvedSlugCategory(null);
          setCategoryLookupError({
            identifier: rawCategory,
            message: 'The selected category could not be found.',
          });
        }
      })
      .catch((loadError) => {
        if (!isActive) return;
        setResolvedSlugCategory(null);
        setCategoryLookupError({
          identifier: rawCategory,
          message: getApiErrorMessage(loadError, 'The selected category could not be found.'),
        });
      });

    return () => {
      isActive = false;
    };
  }, [categories, categoriesLoaded, filters.category]);

  const selectedCategory = useMemo(() => {
    if (!filters.category) return null;
    const objectIdCategory = /^[0-9a-fA-F]{24}$/.test(filters.category);
    const categoryFromList = categories.find((category) =>
      objectIdCategory ? category.id === filters.category : category.slug === filters.category
    );
    if (categoryFromList) return categoryFromList;
    if (
      resolvedSlugCategory?.identifier === filters.category
    ) {
      return resolvedSlugCategory.category;
    }
    return null;
  }, [categories, filters.category, resolvedSlugCategory]);

  const categoryError = useMemo(() => {
    if (!filters.category || !categoriesLoaded) return '';
    if (/^[0-9a-fA-F]{24}$/.test(filters.category)) {
      const exists = categories.some((category) => category.id === filters.category);
      return exists ? '' : 'The selected category is no longer available.';
    }
    return categoryLookupError?.identifier === filters.category
      ? categoryLookupError.message
      : '';
  }, [categories, categoriesLoaded, categoryLookupError, filters.category]);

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
      {selectedCategory ? (
        <nav className="catalog-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/products">Categories</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{selectedCategory.name}</span>
        </nav>
      ) : null}
      <PageIntro
        eyebrow="Catalog"
        title={selectedCategory?.name || 'Products'}
        description={
          selectedCategory?.description ||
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

            <label className="filter-field" htmlFor="product-category">
              <span>Category</span>
              <select
                id="product-category"
                name="category"
                value={selectedCategory?.id || (/^[0-9a-fA-F]{24}$/.test(filters.category) ? filters.category : '')}
                onChange={(event) => updateFilters({ category: event.target.value })}
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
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
            {selectedCategory ? <p className="catalog-active-filter">Category: {selectedCategory.name}</p> : null}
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
