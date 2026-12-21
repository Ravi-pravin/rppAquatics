import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as adminApi from '../api/adminApi.js';
import FormMessage from '../components/FormMessage.jsx';
import Pagination from '../components/Pagination.jsx';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency } from '../utils/orderUtils.js';
import { formatPrice } from '../utils/catalog.js';
import { getAdminErrorMessage, getAdminFieldErrors } from './adminUtils.js';

const getTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const createInitialForm = () => ({
  productId: '',
  supplierName: '',
  quantity: '1',
  unitCost: '',
  purchaseDate: getTodayDateString(),
  notes: '',
});

export default function AdminStockPurchasesPage() {
  const today = getTodayDateString();
  const [products, setProducts] = useState([]);
  const [productsError, setProductsError] = useState('');
  const [results, setResults] = useState({ stockPurchases: [], pagination: null });
  const [productFilter, setProductFilter] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(createInitialForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);

  const activeProducts = useMemo(
    () => products.filter((product) => product.isActive),
    [products]
  );

  const selectedProduct = useMemo(
    () => activeProducts.find((product) => product.id === form.productId) || null,
    [activeProducts, form.productId]
  );

  const parsedQuantity = Number(form.quantity);
  const isValidQuantity = Number.isInteger(parsedQuantity) && parsedQuantity >= 1;
  const stockBefore = selectedProduct ? Number(selectedProduct.stockQuantity ?? 0) : null;
  const stockAfter =
    stockBefore !== null && isValidQuantity ? stockBefore + parsedQuantity : null;

  const parsedUnitCost = form.unitCost === '' ? null : Number(form.unitCost);
  const estimatedTotal =
    isValidQuantity && parsedUnitCost !== null && Number.isFinite(parsedUnitCost) && parsedUnitCost >= 0
      ? parsedUnitCost * parsedQuantity
      : null;

  const loadProducts = useCallback(async () => {
    try {
      const response = await adminApi.listProducts({
        page: 1,
        limit: 50,
        status: 'all',
        sort: 'name',
      });
      setProducts(response.products || []);
      setProductsError('');
    } catch (requestError) {
      setProductsError(getAdminErrorMessage(requestError, 'Unable to load products.'));
    }
  }, []);

  const loadPurchases = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await adminApi.listStockPurchases({
        page,
        limit: 20,
        product: productFilter || undefined,
      });
      if (requestId.current === activeRequest) {
        setResults(response);
      }
    } catch (requestError) {
      if (requestId.current === activeRequest) {
        setError(getAdminErrorMessage(requestError, 'Unable to load stock purchases.'));
      }
    } finally {
      if (requestId.current === activeRequest) {
        setIsLoading(false);
      }
    }
  }, [page, productFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProducts]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPurchases();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadPurchases]);

  const setField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  };

  const submitPurchase = async (event) => {
    event.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    setFormError('');
    setNotice('');
    setFieldErrors({});

    try {
      const response = await adminApi.createStockPurchase({
        productId: form.productId,
        supplierName: form.supplierName.trim(),
        quantity: Number(form.quantity),
        unitCost: Number(form.unitCost),
        purchaseDate: form.purchaseDate,
        notes: form.notes.trim(),
      });

      const updatedStock = response?.product?.stockQuantity;
      const productName = response?.product?.name || selectedProduct?.name || 'Product';
      setNotice(
        updatedStock !== undefined
          ? `Stock purchase recorded. ${productName} stock is now ${updatedStock}.`
          : 'Stock purchase recorded.'
      );
      setForm(createInitialForm());
      setPage(1);
      await Promise.all([loadProducts(), loadPurchases()]);
    } catch (requestError) {
      setFormError(getAdminErrorMessage(requestError, 'Unable to record stock purchase.'));
      setFieldErrors(getAdminFieldErrors(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Inventory</p>
          <h2>Stock purchases</h2>
          <p className="muted">
            Record supplier deliveries to increase product stock. Purchase records are permanent.
          </p>
        </div>
        <button
          className="button button-secondary"
          type="button"
          onClick={() => {
            void loadProducts();
            void loadPurchases();
          }}
          disabled={isLoading}
        >
          Refresh
        </button>
      </div>

      <FormMessage message={notice} tone="success" />
      <FormMessage message={productsError} tone="error" />

      <section className="admin-panel" aria-labelledby="record-stock-purchase-title">
        <h3 id="record-stock-purchase-title">Record stock purchase</h3>
        <FormMessage message={formError} tone="error" />
        <form className="admin-form" onSubmit={submitPurchase}>
          <div className="admin-form-grid">
            <div className="form-field">
              <label htmlFor="purchase-product">Product (active only)</label>
              <select
                id="purchase-product"
                name="productId"
                value={form.productId}
                onChange={setField}
                required
              >
                <option value="">Select a product</option>
                {activeProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.sku}) — Stock: {product.stockQuantity}
                  </option>
                ))}
              </select>
              {fieldErrors.productId ? (
                <small className="form-field-error">{fieldErrors.productId}</small>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="purchase-supplier">Supplier name</label>
              <input
                id="purchase-supplier"
                name="supplierName"
                value={form.supplierName}
                onChange={setField}
                required
                minLength={2}
                maxLength={160}
              />
              {fieldErrors.supplierName ? (
                <small className="form-field-error">{fieldErrors.supplierName}</small>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="purchase-quantity">Quantity</label>
              <input
                id="purchase-quantity"
                name="quantity"
                type="number"
                min="1"
                step="1"
                value={form.quantity}
                onChange={setField}
                required
              />
              {fieldErrors.quantity ? (
                <small className="form-field-error">{fieldErrors.quantity}</small>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="purchase-unit-cost">Unit cost (INR)</label>
              <input
                id="purchase-unit-cost"
                name="unitCost"
                type="number"
                min="0"
                step="0.01"
                value={form.unitCost}
                onChange={setField}
                required
              />
              {fieldErrors.unitCost ? (
                <small className="form-field-error">{fieldErrors.unitCost}</small>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="purchase-date">Purchase date</label>
              <input
                id="purchase-date"
                name="purchaseDate"
                type="date"
                max={today}
                value={form.purchaseDate}
                onChange={setField}
                required
              />
              {fieldErrors.purchaseDate ? (
                <small className="form-field-error">{fieldErrors.purchaseDate}</small>
              ) : null}
            </div>
          </div>

          {selectedProduct ? (
            <div className="admin-metric-grid" aria-live="polite" aria-label="Stock impact preview">
              <article className="admin-metric-card">
                <p>Current stock</p>
                <strong>{stockBefore}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Stock after purchase</p>
                <strong>{stockAfter !== null ? stockAfter : '—'}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Estimated total cost</p>
                <strong>{estimatedTotal !== null ? formatPrice(estimatedTotal) : '—'}</strong>
              </article>
            </div>
          ) : null}

          <div className="form-field">
            <label htmlFor="purchase-notes">Notes (optional)</label>
            <textarea
              id="purchase-notes"
              name="notes"
              value={form.notes}
              onChange={setField}
              maxLength={500}
            />
            {fieldErrors.notes ? (
              <small className="form-field-error">{fieldErrors.notes}</small>
            ) : null}
          </div>

          <div className="admin-form-actions">
            <button className="button button-primary" type="submit" disabled={isSaving}>
              {isSaving ? 'Recording...' : 'Record stock purchase'}
            </button>
          </div>
        </form>
      </section>

      <div className="admin-toolbar">
        <div className="form-field">
          <label htmlFor="stock-purchase-filter-product">Filter by product</label>
          <select
            id="stock-purchase-filter-product"
            value={productFilter}
            onChange={(event) => {
              setPage(1);
              setProductFilter(event.target.value);
            }}
          >
            <option value="">All products</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.sku})
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? <p role="status">Loading stock purchases...</p> : null}
      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadPurchases}>
            Try again
          </button>
        </>
      ) : null}
      {!isLoading && !error && results.stockPurchases.length === 0 ? (
        <p className="admin-empty-state">No stock purchases recorded yet.</p>
      ) : null}
      {!isLoading && !error && results.stockPurchases.length > 0 ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Supplier</th>
                  <th>Qty</th>
                  <th>Unit cost</th>
                  <th>Total cost</th>
                  <th>Recorded by</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {results.stockPurchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>{formatDate(purchase.purchaseDate)}</td>
                    <td>
                      {purchase.productName} ({purchase.sku})
                    </td>
                    <td>{purchase.supplierName}</td>
                    <td>+{purchase.quantity}</td>
                    <td>{formatMinorCurrency(purchase.unitCostMinor)}</td>
                    <td>{formatMinorCurrency(purchase.totalCostMinor)}</td>
                    <td>{purchase.recordedBy?.name || 'Admin'}</td>
                    <td>{purchase.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {results.pagination ? (
            <Pagination pagination={results.pagination} onPageChange={setPage} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
