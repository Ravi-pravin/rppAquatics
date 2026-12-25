import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import FormMessage from '../components/FormMessage.jsx';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency } from '../utils/orderUtils.js';

const ORDER_METRIC_CARDS = [
  { key: 'totalOrders', label: 'Total orders' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadDashboard = useCallback(async () => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await getDashboard();
      if (requestId.current === activeRequestId) setDashboard(response ?? null);
    } catch (requestError) {
      if (requestId.current === activeRequestId) {
        setError(getApiErrorMessage(requestError, 'Unable to load dashboard summary.'));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const activeRequestId = ++requestId.current;
    getDashboard()
      .then((response) => {
        if (active && requestId.current === activeRequestId) {
          setDashboard(response ?? null);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && requestId.current === activeRequestId) {
          setError(getApiErrorMessage(requestError, 'Unable to load dashboard summary.'));
        }
      })
      .finally(() => {
        if (active && requestId.current === activeRequestId) setIsLoading(false);
      });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, []);

  const inventory = dashboard?.inventory;
  const stockPurchases = dashboard?.stockPurchases;
  const orders = dashboard?.orders;

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Store management</p>
          <h2>Overview</h2>
          <p className="muted">Live summary of inventory, supplier stock purchases, and customer orders.</p>
        </div>
        <button className="button button-secondary" type="button" onClick={loadDashboard} disabled={isLoading}>
          Refresh
        </button>
      </div>

      {isLoading ? <p role="status">Loading dashboard summary...</p> : null}
      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadDashboard}>
            Try again
          </button>
        </>
      ) : null}
      {!isLoading && !error && !dashboard ? (
        <p className="admin-empty-state">No dashboard summary is available.</p>
      ) : null}

      {!isLoading && !error && dashboard ? (
        <>
          <section className="admin-panel" aria-labelledby="dashboard-inventory-heading">
            <div className="admin-page-heading">
              <div>
                <h3 id="dashboard-inventory-heading">Inventory</h3>
                <p className="muted">
                  Stock units, out-of-stock (0), and low-stock (1–5) counts include active products only.
                </p>
              </div>
              <Link className="button button-secondary" to="/admin/products">
                Manage products
              </Link>
            </div>

            <div className="admin-metric-grid">
              <article className="admin-metric-card">
                <p>Total products</p>
                <strong>{inventory?.totalProducts ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Active products</p>
                <strong>{inventory?.activeProducts ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Total stock units (active)</p>
                <strong>{inventory?.totalStockUnits ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Out of stock (active)</p>
                <strong>{inventory?.outOfStockCount ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Low stock 1–5 (active)</p>
                <strong>{inventory?.lowStockCount ?? 0}</strong>
              </article>
            </div>

            <h4>Low-stock &amp; out-of-stock active products</h4>
            {inventory?.attentionProducts?.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Current stock</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventory.attentionProducts.map((product) => (
                      <tr key={product.id}>
                        <td>{product.name}</td>
                        <td>{product.sku}</td>
                        <td>{product.stockQuantity}</td>
                        <td>
                          {product.stockQuantity === 0 ? 'Out of stock' : 'Low stock'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No active products are currently low or out of stock.</p>
            )}
          </section>

          <section className="admin-panel" aria-labelledby="dashboard-purchases-heading">
            <div className="admin-page-heading">
              <div>
                <h3 id="dashboard-purchases-heading">Stock purchases</h3>
                <p className="muted">Totals from recorded supplier deliveries.</p>
              </div>
              <Link className="button button-secondary" to="/admin/stock-purchases">
                Record stock purchase
              </Link>
            </div>

            <div className="admin-metric-grid">
              <article className="admin-metric-card">
                <p>Total purchases</p>
                <strong>{stockPurchases?.totalPurchases ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Total units purchased</p>
                <strong>{stockPurchases?.totalUnitsPurchased ?? 0}</strong>
              </article>
              <article className="admin-metric-card">
                <p>Total spend</p>
                <strong>{formatMinorCurrency(stockPurchases?.totalSpendMinor ?? 0)}</strong>
              </article>
            </div>

            <h4>5 most recent purchases</h4>
            {stockPurchases?.recentPurchases?.length ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Product</th>
                      <th>Supplier</th>
                      <th>Qty</th>
                      <th>Total cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockPurchases.recentPurchases.map((purchase) => (
                      <tr key={purchase.id}>
                        <td>{formatDate(purchase.purchaseDate)}</td>
                        <td>{purchase.productName} ({purchase.sku})</td>
                        <td>{purchase.supplierName}</td>
                        <td>+{purchase.quantity}</td>
                        <td>{formatMinorCurrency(purchase.totalCostMinor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No stock purchases recorded yet.</p>
            )}
          </section>

          <section className="admin-panel" aria-labelledby="dashboard-orders-heading">
            <div className="admin-page-heading">
              <div>
                <h3 id="dashboard-orders-heading">Orders</h3>
                <p className="muted">Order counts by status (including mapped legacy orders).</p>
              </div>
              <Link className="button button-secondary" to="/admin/orders">
                Manage orders
              </Link>
            </div>

            <div className="admin-metric-grid">
              {ORDER_METRIC_CARDS.map((metric) => (
                <article className="admin-metric-card" key={metric.key}>
                  <p>{metric.label}</p>
                  <strong>{orders?.[metric.key] ?? 0}</strong>
                </article>
              ))}
            </div>
          </section>
        </>
      ) : null}

      <section className="admin-panel">
        <h3>Management shortcuts</h3>
        <div className="admin-shortcuts">
          <Link className="admin-shortcut" to="/admin/products">
            <strong>Manage products</strong>
            <span>Update catalog details, prices, stock, and visibility.</span>
          </Link>
          <Link className="admin-shortcut" to="/admin/stock-purchases">
            <strong>Stock purchases</strong>
            <span>Record supplier deliveries and increase product inventory.</span>
          </Link>
          <Link className="admin-shortcut" to="/admin/categories">
            <strong>Manage categories</strong>
            <span>Organize product categories and review references.</span>
          </Link>
          <Link className="admin-shortcut" to="/admin/orders">
            <strong>Manage orders</strong>
            <span>Review customer orders and update order status.</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
