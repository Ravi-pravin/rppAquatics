import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import FormMessage from '../components/FormMessage.jsx';

const METRICS = [
  { key: 'totalProducts', label: 'Total products' },
  { key: 'activeProducts', label: 'Active products' },
  { key: 'totalCategories', label: 'Total categories' },
  { key: 'activeCategories', label: 'Active categories' },
  { key: 'totalOrders', label: 'Total orders' },
  { key: 'pendingOrders', label: 'Pending orders' },
  { key: 'confirmedOrders', label: 'Confirmed orders' },
  { key: 'processingOrders', label: 'Processing orders' },
  { key: 'shippedOrders', label: 'Shipped orders' },
  { key: 'deliveredOrders', label: 'Delivered orders' },
  { key: 'cancelledOrders', label: 'Cancelled orders' },
];

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadDashboard = useCallback(async () => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await getDashboard();
      if (requestId.current === activeRequestId) setMetrics(response?.metrics ?? null);
    } catch (requestError) {
      if (requestId.current === activeRequestId) {
        setError(getApiErrorMessage(requestError, 'Unable to load dashboard metrics.'));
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
          setMetrics(response?.metrics ?? null);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && requestId.current === activeRequestId) {
          setError(getApiErrorMessage(requestError, 'Unable to load dashboard metrics.'));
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

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Store management</p>
          <h2>Overview</h2>
          <p className="muted">Current totals from the product, category, and order records.</p>
        </div>
        <button className="button button-secondary" type="button" onClick={loadDashboard} disabled={isLoading}>
          Refresh
        </button>
      </div>

      {isLoading ? <p role="status">Loading dashboard metrics...</p> : null}
      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadDashboard}>
            Try again
          </button>
        </>
      ) : null}
      {!isLoading && !error && !metrics ? (
        <p className="admin-empty-state">No dashboard metrics are available.</p>
      ) : null}
      {!isLoading && !error && metrics ? (
        <div className="admin-metric-grid">
          {METRICS.map((metric) => (
            <article className="admin-metric-card" key={metric.key}>
              <p>{metric.label}</p>
              <strong>{metrics[metric.key]}</strong>
            </article>
          ))}
        </div>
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
        </div>
      </section>

      <section className="admin-panel">
        <h3>Order management</h3>
        <p className="muted">Review customer orders, advance order status, or cancel orders before delivery.</p>
        <Link className="button button-secondary" to="/admin/orders">Manage orders</Link>
      </section>
    </div>
  );
}
