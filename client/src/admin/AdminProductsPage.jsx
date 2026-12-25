import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createProduct, deleteProduct, updateProduct } from '../api/productApi.js';
import * as adminApi from '../api/adminApi.js';
import {
  getAdminErrorMessage,
  getAdminFieldErrors,
  getStatusClass,
  runMutationWithLatestFilters,
} from './adminUtils.js';
import {
  buildAdminCategoryQuery,
  getRetainedCategoryOption,
} from './adminCategoryOptions.js';
import {
  buildProductPayload,
  categoryIdOf,
  refreshEditedProductAfterStockConflict,
} from './productEditUtils.js';
import FormMessage from '../components/FormMessage.jsx';
import Pagination from '../components/Pagination.jsx';
import { resolveImageUrl } from '../utils/imageUrl.js';

const EMPTY_FORM = {
  name: '',
  description: '',
  sku: '',
  price: '',
  discountPrice: '',
  stockQuantity: '0',
  categoryId: '',
  images: [],
  isActive: true,
  isFeatured: false,
};

const productToForm = (product) => ({
  name: product.name || '',
  description: product.description || '',
  sku: product.sku || '',
  price: String(product.price ?? ''),
  discountPrice:
    product.discountPrice === null || product.discountPrice === undefined
      ? ''
      : String(product.discountPrice),
  stockQuantity: String(product.stockQuantity ?? 0),
  categoryId: categoryIdOf(product.category),
  images: (product.images || []).map((image) => ({
    url: image.url || '',
    altText: image.altText || '',
  })),
  isActive: Boolean(product.isActive),
  isFeatured: Boolean(product.isFeatured),
});

export default function AdminProductsPage() {
  const [results, setResults] = useState({ products: [], pagination: null });
  const [categoryResults, setCategoryResults] = useState({ categories: [], pagination: null });
  const [categoryFilters, setCategoryFilters] = useState({ page: 1, search: '' });
  const [categorySearchInput, setCategorySearchInput] = useState('');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [selectedCategoryOption, setSelectedCategoryOption] = useState(null);
  const [filters, setFilters] = useState({ page: 1, limit: 20, search: '', status: 'all' });
  const [searchInput, setSearchInput] = useState('');
  const [form, setForm] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [stockRefreshRequired, setStockRefreshRequired] = useState(false);
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);
  const categoryRequestId = useRef(0);
  const filtersRef = useRef(filters);
  const stockConflictRefreshRef = useRef(null);

  useLayoutEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const reloadProducts = async (query = filtersRef.current) => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await adminApi.listProducts(query);
      if (requestId.current === activeRequestId) setResults(response);
      return requestId.current === activeRequestId ? response : null;
    } catch (requestError) {
      if (requestId.current === activeRequestId) {
        setError(getAdminErrorMessage(requestError, 'Unable to load products.'));
      }
      return null;
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const activeRequestId = ++requestId.current;
    adminApi
      .listProducts(filters)
      .then((response) => {
        if (active && requestId.current === activeRequestId) {
          setResults(response);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && requestId.current === activeRequestId) {
          setError(getAdminErrorMessage(requestError, 'Unable to load products.'));
        }
      })
      .finally(() => {
        if (active && requestId.current === activeRequestId) setIsLoading(false);
      });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [filters]);

  useEffect(() => {
    if (!categoryPickerOpen) return undefined;
    let active = true;
    const activeRequestId = ++categoryRequestId.current;
    adminApi
      .listCategories(buildAdminCategoryQuery(categoryFilters.page, categoryFilters.search))
      .then((response) => {
        if (active && categoryRequestId.current === activeRequestId) {
          setCategoryResults(response);
          setCategoryError('');
        }
      })
      .catch((requestError) => {
        if (active && categoryRequestId.current === activeRequestId) {
          setCategoryError(getAdminErrorMessage(requestError, 'Unable to load active categories.'));
        }
      })
      .finally(() => {
        if (active && categoryRequestId.current === activeRequestId) setCategoryLoading(false);
      });
    return () => {
      active = false;
      categoryRequestId.current += 1;
    };
  }, [categoryFilters, categoryPickerOpen]);

  const startCreate = () => {
    setEditingProduct(null);
    setForm({ ...EMPTY_FORM });
    setSelectedCategoryOption(null);
    setCategoryFilters({ page: 1, search: '' });
    setCategorySearchInput('');
    setCategoryPickerOpen(true);
    setCategoryLoading(true);
    setCategoryError('');
    setFieldErrors({});
    setFormError('');
    setStockRefreshRequired(false);
    setNotice('');
  };

  const startEdit = (product) => {
    setEditingProduct(product);
    setForm(productToForm(product));
    const selectedCategoryId = categoryIdOf(product.category);
    setSelectedCategoryOption(
      selectedCategoryId
        ? {
            id: selectedCategoryId,
            name:
              typeof product.category === 'object'
                ? product.category.name || 'Current category'
                : 'Current category',
          }
        : null
    );
    setCategoryFilters({ page: 1, search: '' });
    setCategorySearchInput('');
    setCategoryPickerOpen(true);
    setCategoryLoading(true);
    setCategoryError('');
    setFieldErrors({});
    setFormError('');
    setStockRefreshRequired(false);
    setNotice('');
  };

  const closeForm = () => {
    setForm(null);
    setEditingProduct(null);
    setCategoryPickerOpen(false);
    setFieldErrors({});
    setFormError('');
    setStockRefreshRequired(false);
  };

  const setField = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const submitCategorySearch = () => {
    setCategoryLoading(true);
    setCategoryError('');
    setCategoryFilters((current) => ({ ...current, page: 1, search: categorySearchInput.trim() }));
  };

  const handleCategorySearchKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitCategorySearch();
    }
  };

  const changeCategoryPage = (page) => {
    setCategoryLoading(true);
    setCategoryError('');
    setCategoryFilters((current) => ({ ...current, page }));
  };

  const selectCategory = (event) => {
    const categoryId = event.target.value;
    setForm((current) => ({ ...current, categoryId }));
    setSelectedCategoryOption(
      categoryResults.categories.find((category) => category.id === categoryId) || null
    );
  };

  const setImageField = (index, field, value) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, imageIndex) =>
        imageIndex === index ? { ...image, [field]: value } : image
      ),
    }));
  };

  const addImage = () => {
    setForm((current) => ({
      ...current,
      images: [...current.images, { url: '', altText: '' }],
    }));
  };

  const removeImage = (index) => {
    setForm((current) => ({
      ...current,
      images: current.images.filter((_image, imageIndex) => imageIndex !== index),
    }));
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setIsLoading(true);
    setError('');
    setFilters((current) => ({ ...current, page: 1, search: searchInput.trim() }));
  };

  const refreshLatestStock = async (product) => {
    if (stockConflictRefreshRef.current) {
      return stockConflictRefreshRef.current;
    }

    const refreshPromise = refreshEditedProductAfterStockConflict({
      productId: product.id,
      reloadCurrentList: () => reloadProducts(filtersRef.current),
      loadProductFallback: async () => {
        const response = await adminApi.listProducts({
          page: 1,
          limit: 50,
          search: product.sku,
          status: 'all',
        });
        return response.products.find((item) => item.id === product.id) || null;
      },
      getRequestGeneration: () => requestId.current,
      setResults,
      setEditingProduct,
      setForm,
    });
    stockConflictRefreshRef.current = refreshPromise;

    try {
      return await refreshPromise;
    } finally {
      if (stockConflictRefreshRef.current === refreshPromise) {
        stockConflictRefreshRef.current = null;
      }
    }
  };

  const retryStockRefresh = async () => {
    if (!editingProduct || isSaving) return;

    setIsSaving(true);
    try {
      const latestProduct = await refreshLatestStock(editingProduct);
      if (!latestProduct) {
        setStockRefreshRequired(true);
        setFormError('Stock changed, but the latest value could not be loaded. Refresh and retry before saving.');
        return;
      }
      setStockRefreshRequired(false);
      setFormError(`Latest stock (${latestProduct.stockQuantity}) loaded. Review it before saving again.`);
    } catch (requestError) {
      setStockRefreshRequired(true);
      setFormError(
        `Stock changed, but the latest value could not be loaded. ${getAdminErrorMessage(
          requestError,
          'Retry refreshing before saving.'
        )}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setFormError('');
    setFieldErrors({});

    const payload = buildProductPayload(form, editingProduct);

    try {
      await runMutationWithLatestFilters(
        () =>
          editingProduct
            ? updateProduct(editingProduct.id, payload)
            : createProduct(payload),
        () => filtersRef.current,
        reloadProducts
      );
      if (editingProduct) {
        setNotice('Product updated.');
      } else {
        setNotice('Product created.');
      }
      closeForm();
    } catch (requestError) {
      const isStockConflict =
        requestError?.response?.status === 409 &&
        /stock changed/i.test(requestError.response.data?.message || '');

      if (isStockConflict && editingProduct) {
        setStockRefreshRequired(true);
        setFormError('Stock changed while you were editing. Loading the latest stock value...');
        try {
          const latestProduct = await refreshLatestStock(editingProduct);
          if (latestProduct) {
            setStockRefreshRequired(false);
            setFormError(
              `Stock changed. Latest stock (${latestProduct.stockQuantity}) has been loaded. Review it before saving again.`
            );
          } else {
            setFormError(
              'Stock changed, but the latest value could not be loaded. Refresh and retry before saving.'
            );
          }
        } catch (refreshError) {
          setFormError(
            `Stock changed, but the latest value could not be loaded. ${getAdminErrorMessage(
              refreshError,
              'Retry refreshing before saving.'
            )}`
          );
        }
      } else {
        setFormError(getAdminErrorMessage(requestError, 'Unable to save product.'));
      }
      setFieldErrors(getAdminFieldErrors(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleProductStatus = async (product) => {
    setNotice('');
    setError('');
    try {
      await runMutationWithLatestFilters(
        () => updateProduct(product.id, { isActive: !product.isActive }),
        () => filtersRef.current,
        reloadProducts
      );
      setNotice(`Product ${product.isActive ? 'deactivated' : 'activated'}.`);
    } catch (requestError) {
      setError(getAdminErrorMessage(requestError, 'Unable to update product status.'));
    }
  };

  const removeProduct = async (product) => {
    if (!window.confirm(`Permanently delete "${product.name}"? This cannot be undone.`)) return;
    setNotice('');
    setError('');
    try {
      await runMutationWithLatestFilters(
        () => deleteProduct(product.id),
        () => filtersRef.current,
        reloadProducts
      );
      setNotice('Product deleted.');
    } catch (requestError) {
      setError(getAdminErrorMessage(requestError, 'Unable to delete product.'));
    }
  };

  const retainedCategoryOption = getRetainedCategoryOption(
    selectedCategoryOption,
    categoryResults.categories
  );

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Catalog</p>
          <h2>Products</h2>
          <p className="muted">Create, edit, publish, and maintain product inventory.</p>
        </div>
        <button className="button button-primary" type="button" onClick={startCreate}>
          Add product
        </button>
      </div>

      <FormMessage message={notice} />
      <FormMessage message={error} tone="error" />

      {form ? (
        <section className="admin-panel" aria-labelledby="product-form-title">
          <h3 id="product-form-title">{editingProduct ? 'Edit product' : 'Create product'}</h3>
          <FormMessage message={formError} tone="error" />
          <form className="admin-form" onSubmit={submitForm}>
            <div className="admin-form-grid">
              <div className="form-field">
                <label htmlFor="admin-product-name">Name</label>
                <input id="admin-product-name" name="name" value={form.name} onChange={setField} required minLength={2} maxLength={160} />
                {fieldErrors.name ? <small className="form-field-error">{fieldErrors.name}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-product-sku">SKU</label>
                <input id="admin-product-sku" name="sku" value={form.sku} onChange={setField} required maxLength={64} />
                {fieldErrors.sku ? <small className="form-field-error">{fieldErrors.sku}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-product-price">Price</label>
                <input id="admin-product-price" name="price" type="number" min="0" step="0.01" value={form.price} onChange={setField} required />
                {fieldErrors.price ? <small className="form-field-error">{fieldErrors.price}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-product-discount">Discount price (optional)</label>
                <input id="admin-product-discount" name="discountPrice" type="number" min="0" step="0.01" value={form.discountPrice} onChange={setField} />
                {fieldErrors.discountPrice ? <small className="form-field-error">{fieldErrors.discountPrice}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-product-stock">Stock quantity</label>
                <input id="admin-product-stock" name="stockQuantity" type="number" min="0" step="1" value={form.stockQuantity} onChange={setField} required />
                {fieldErrors.stockQuantity ? <small className="form-field-error">{fieldErrors.stockQuantity}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-product-category-search">Find active category</label>
                <div className="admin-category-search">
                  <input
                    id="admin-product-category-search"
                    value={categorySearchInput}
                    onChange={(event) => setCategorySearchInput(event.target.value)}
                    onKeyDown={handleCategorySearchKeyDown}
                    maxLength={120}
                    aria-label="Search active categories"
                  />
                  <button className="button button-secondary" type="button" onClick={submitCategorySearch}>
                    Search
                  </button>
                </div>
                {categoryLoading ? <p role="status">Loading categories...</p> : null}
                <FormMessage message={categoryError} tone="error" />
                {!categoryLoading && !categoryError && categoryResults.categories.length === 0 ? (
                  <p className="muted">No active categories match this search.</p>
                ) : null}
                <label htmlFor="admin-product-category">Assign category</label>
                <select
                  id="admin-product-category"
                  name="categoryId"
                  value={form.categoryId}
                  onChange={selectCategory}
                  disabled={categoryLoading || Boolean(categoryError)}
                >
                  <option value="">Uncategorized</option>
                  {retainedCategoryOption ? (
                    <option value={retainedCategoryOption.id}>
                      {retainedCategoryOption.name} (selected, outside this page)
                    </option>
                  ) : null}
                  {categoryResults.categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                {fieldErrors.category ? <small className="form-field-error">{fieldErrors.category}</small> : null}
                {!categoryLoading && !categoryError && categoryResults.pagination?.totalPages > 1 ? (
                  <nav className="admin-category-pagination" aria-label="Category search results pages">
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => changeCategoryPage(categoryResults.pagination.page - 1)}
                      disabled={!categoryResults.pagination.hasPreviousPage}
                    >
                      Previous
                    </button>
                    <span aria-live="polite">
                      Page {categoryResults.pagination.page} of {categoryResults.pagination.totalPages}
                    </span>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={() => changeCategoryPage(categoryResults.pagination.page + 1)}
                      disabled={!categoryResults.pagination.hasNextPage}
                    >
                      Next
                    </button>
                  </nav>
                ) : null}
              </div>
            </div>
            <fieldset className="admin-image-fieldset">
              <legend>Product image URLs (up to 10)</legend>
              <p className="muted">Full ImageKit link or path like /products/name.jpg</p>
              {form.images.map((image, index) => (
                <div className="admin-image-row" key={`product-image-${index}`}>
                  <div className="form-field">
                    <label htmlFor={`admin-product-image-${index}`}>Image URL or path {index + 1}</label>
                    <input
                      id={`admin-product-image-${index}`}
                      type="text"
                      maxLength={2048}
                      placeholder="/products/name.jpg"
                      value={image.url}
                      onChange={(event) => setImageField(index, 'url', event.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor={`admin-product-image-alt-${index}`}>Alt text</label>
                    <input
                      id={`admin-product-image-alt-${index}`}
                      maxLength={120}
                      value={image.altText}
                      onChange={(event) => setImageField(index, 'altText', event.target.value)}
                    />
                  </div>
                  {image.url.trim() ? (
                    <img
                      className="admin-image-preview"
                      src={resolveImageUrl(image.url)}
                      alt={image.altText || `Product preview ${index + 1}`}
                    />
                  ) : null}
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={() => removeImage(index)}
                    aria-label={`Remove image ${index + 1}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
              {fieldErrors.images ? <small className="form-field-error">{fieldErrors.images}</small> : null}
              <button
                className="button button-secondary"
                type="button"
                onClick={addImage}
                disabled={form.images.length >= 10}
              >
                Add image URL
              </button>
            </fieldset>
            <div className="form-field">
              <label htmlFor="admin-product-description">Description</label>
              <textarea id="admin-product-description" name="description" value={form.description} onChange={setField} required minLength={10} maxLength={5000} />
              {fieldErrors.description ? <small className="form-field-error">{fieldErrors.description}</small> : null}
            </div>
            <div className="admin-check-row">
              <label><input name="isActive" type="checkbox" checked={form.isActive} onChange={setField} /> Active</label>
              <label><input name="isFeatured" type="checkbox" checked={form.isFeatured} onChange={setField} /> Featured</label>
            </div>
            <div className="admin-form-actions">
              <button
                className="button button-primary"
                type="submit"
                disabled={isSaving || stockRefreshRequired}
              >
                {isSaving ? 'Saving...' : 'Save product'}
              </button>
              {stockRefreshRequired ? (
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={retryStockRefresh}
                  disabled={isSaving}
                >
                  {isSaving ? 'Refreshing...' : 'Refresh latest stock'}
                </button>
              ) : null}
              <button className="button button-secondary" type="button" onClick={closeForm} disabled={isSaving}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <form className="admin-toolbar" onSubmit={submitSearch}>
        <div className="form-field">
          <label htmlFor="admin-product-search">Search products</label>
          <input id="admin-product-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} />
        </div>
        <div className="form-field">
          <label htmlFor="admin-product-status">Status</label>
          <select
            id="admin-product-status"
            value={filters.status}
            onChange={(event) => {
              setIsLoading(true);
              setError('');
              setFilters((current) => ({ ...current, page: 1, status: event.target.value }));
            }}
          >
            <option value="all">All products</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button className="button button-secondary" type="submit">Search</button>
      </form>

      {isLoading ? <p role="status">Loading products...</p> : null}
      {!isLoading && error ? (
        <button className="button button-secondary" type="button" onClick={reloadProducts}>Try again</button>
      ) : null}
      {!isLoading && !error && results.products.length === 0 ? (
        <p className="admin-empty-state">No products match these filters.</p>
      ) : null}
      {!isLoading && results.products.length > 0 ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {results.products.map((product) => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{product.sku}</td>
                  <td>{typeof product.category === 'object' ? product.category?.name : '—'}</td>
                  <td>{Number(product.price).toFixed(2)}</td>
                  <td>{product.stockQuantity}</td>
                  <td><span className={getStatusClass(product.isActive)}>{product.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="admin-row-actions">
                      <button className="button button-secondary" type="button" onClick={() => startEdit(product)}>Edit</button>
                      <button className="button button-secondary" type="button" onClick={() => toggleProductStatus(product)}>
                        {product.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button className="button button-secondary" type="button" onClick={() => removeProduct(product)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!isLoading ? (
        <Pagination
          pagination={results.pagination}
          onPageChange={(page) => {
            setIsLoading(true);
            setError('');
            setFilters((current) => ({ ...current, page }));
          }}
        />
      ) : null}
    </div>
  );
}
