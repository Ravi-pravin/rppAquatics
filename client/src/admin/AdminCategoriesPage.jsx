import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createCategory, deleteCategory, updateCategory } from '../api/categoryApi.js';
import * as adminApi from '../api/adminApi.js';
import FormMessage from '../components/FormMessage.jsx';
import Pagination from '../components/Pagination.jsx';
import { resolveImageUrl } from '../utils/imageUrl.js';
import {
  getAdminErrorMessage,
  getAdminFieldErrors,
  getStatusClass,
  runMutationWithLatestFilters,
} from './adminUtils.js';

const EMPTY_FORM = {
  name: '',
  description: '',
  imageUrl: '',
  imageAltText: '',
  isActive: true,
};

const categoryToForm = (category) => ({
  name: category.name || '',
  description: category.description || '',
  imageUrl: category.image?.url || '',
  imageAltText: category.image?.altText || '',
  isActive: Boolean(category.isActive),
});

export default function AdminCategoriesPage() {
  const [results, setResults] = useState({ categories: [], pagination: null });
  const [filters, setFilters] = useState({ page: 1, limit: 20, search: '', status: 'all' });
  const [searchInput, setSearchInput] = useState('');
  const [form, setForm] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);
  const filtersRef = useRef(filters);

  useLayoutEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const reloadCategories = async (query = filtersRef.current) => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await adminApi.listCategories(query);
      if (requestId.current === activeRequestId) setResults(response);
    } catch (requestError) {
      if (requestId.current === activeRequestId) {
        setError(getAdminErrorMessage(requestError, 'Unable to load categories.'));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const activeRequestId = ++requestId.current;
    adminApi
      .listCategories(filters)
      .then((response) => {
        if (active && requestId.current === activeRequestId) {
          setResults(response);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && requestId.current === activeRequestId) {
          setError(getAdminErrorMessage(requestError, 'Unable to load categories.'));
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

  const openCreate = () => {
    setEditingCategory(null);
    setForm({ ...EMPTY_FORM });
    setFieldErrors({});
    setFormError('');
    setNotice('');
  };

  const openEdit = (category) => {
    setEditingCategory(category);
    setForm(categoryToForm(category));
    setFieldErrors({});
    setFormError('');
    setNotice('');
  };

  const closeForm = () => {
    setForm(null);
    setEditingCategory(null);
    setFieldErrors({});
    setFormError('');
  };

  const setField = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setIsLoading(true);
    setError('');
    setFilters((current) => ({ ...current, page: 1, search: searchInput.trim() }));
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setFormError('');
    setFieldErrors({});
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      image: form.imageUrl.trim()
        ? { url: form.imageUrl.trim(), altText: form.imageAltText.trim() }
        : null,
    };

    try {
      await runMutationWithLatestFilters(
        () =>
          editingCategory
            ? updateCategory(editingCategory.id, { ...payload, isActive: form.isActive })
            : createCategory({ ...payload, isActive: form.isActive }),
        () => filtersRef.current,
        reloadCategories
      );
      if (editingCategory) {
        setNotice('Category updated.');
      } else {
        setNotice('Category created.');
      }
      closeForm();
    } catch (requestError) {
      setFormError(getAdminErrorMessage(requestError, 'Unable to save category.'));
      setFieldErrors(getAdminFieldErrors(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCategoryStatus = async (category) => {
    setNotice('');
    setError('');
    try {
      await runMutationWithLatestFilters(
        () => updateCategory(category.id, { isActive: !category.isActive }),
        () => filtersRef.current,
        reloadCategories
      );
      setNotice(`Category ${category.isActive ? 'deactivated' : 'activated'}.`);
    } catch (requestError) {
      setError(getAdminErrorMessage(requestError, 'Unable to update category status.'));
    }
  };

  const removeCategory = async (category) => {
    if (!window.confirm(`Permanently delete "${category.name}"?`)) return;
    setNotice('');
    setError('');
    try {
      await runMutationWithLatestFilters(
        () => deleteCategory(category.id),
        () => filtersRef.current,
        reloadCategories
      );
      setNotice('Category deleted.');
    } catch (requestError) {
      setError(
        getAdminErrorMessage(
          requestError,
          'Unable to delete category. Remove its product references first.'
        )
      );
    }
  };

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Catalog</p>
          <h2>Categories</h2>
          <p className="muted">Manage category details and review product references before removal.</p>
        </div>
        <button className="button button-primary" type="button" onClick={openCreate}>
          Add category
        </button>
      </div>

      <FormMessage message={notice} />
      <FormMessage message={error} tone="error" />

      {form ? (
        <section className="admin-panel" aria-labelledby="category-form-title">
          <h3 id="category-form-title">{editingCategory ? 'Edit category' : 'Create category'}</h3>
          <FormMessage message={formError} tone="error" />
          <form className="admin-form" onSubmit={submitForm}>
            <div className="admin-form-grid">
              <div className="form-field">
                <label htmlFor="admin-category-name">Name</label>
                <input id="admin-category-name" name="name" value={form.name} onChange={setField} required minLength={2} maxLength={100} />
                {fieldErrors.name ? <small className="form-field-error">{fieldErrors.name}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-category-image">Image URL or path</label>
                <input
                  id="admin-category-image"
                  name="imageUrl"
                  type="text"
                  maxLength={2048}
                  placeholder="/products/name.jpg"
                  value={form.imageUrl}
                  onChange={setField}
                />
                <small className="muted">Full ImageKit link or path like /products/name.jpg</small>
                {fieldErrors.image ? <small className="form-field-error">{fieldErrors.image}</small> : null}
              </div>
              <div className="form-field">
                <label htmlFor="admin-category-image-alt">Image alt text</label>
                <input id="admin-category-image-alt" name="imageAltText" maxLength={120} value={form.imageAltText} onChange={setField} />
              </div>
              {form.imageUrl.trim() ? (
                <div className="form-field">
                  <span>Preview</span>
                  <img
                    className="admin-image-preview"
                    src={resolveImageUrl(form.imageUrl)}
                    alt={form.imageAltText || form.name || 'Category preview'}
                  />
                </div>
              ) : null}
            </div>
            <div className="form-field">
              <label htmlFor="admin-category-description">Description</label>
              <textarea id="admin-category-description" name="description" value={form.description} onChange={setField} maxLength={1000} />
              {fieldErrors.description ? <small className="form-field-error">{fieldErrors.description}</small> : null}
            </div>
            <div className="admin-check-row">
              <label><input name="isActive" type="checkbox" checked={form.isActive} onChange={setField} /> Active</label>
            </div>
            <div className="admin-form-actions">
              <button className="button button-primary" type="submit" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save category'}
              </button>
              <button className="button button-secondary" type="button" onClick={closeForm} disabled={isSaving}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <form className="admin-toolbar" onSubmit={submitSearch}>
        <div className="form-field">
          <label htmlFor="admin-category-search">Search categories</label>
          <input id="admin-category-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} />
        </div>
        <div className="form-field">
          <label htmlFor="admin-category-status">Status</label>
          <select
            id="admin-category-status"
            value={filters.status}
            onChange={(event) => {
              setIsLoading(true);
              setError('');
              setFilters((current) => ({ ...current, page: 1, status: event.target.value }));
            }}
          >
            <option value="all">All categories</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button className="button button-secondary" type="submit">Search</button>
      </form>

      {isLoading ? <p role="status">Loading categories...</p> : null}
      {!isLoading && error ? (
        <button className="button button-secondary" type="button" onClick={reloadCategories}>Try again</button>
      ) : null}
      {!isLoading && !error && results.categories.length === 0 ? (
        <p className="admin-empty-state">No categories match these filters.</p>
      ) : null}
      {!isLoading && results.categories.length > 0 ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Category</th><th>Products</th><th>Active references</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {results.categories.map((category) => (
                <tr key={category.id}>
                  <td>{category.name}</td>
                  <td>{category.productCount}</td>
                  <td>{category.activeProductCount}</td>
                  <td><span className={getStatusClass(category.isActive)}>{category.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="admin-row-actions">
                      <button className="button button-secondary" type="button" onClick={() => openEdit(category)}>Edit</button>
                      <button className="button button-secondary" type="button" onClick={() => toggleCategoryStatus(category)}>
                        {category.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button className="button button-secondary" type="button" onClick={() => removeCategory(category)}>Delete</button>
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
