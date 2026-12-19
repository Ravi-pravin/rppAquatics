import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { listOrders } from '../api/orderApi.js';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import Pagination from '../components/Pagination.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency } from '../utils/orderUtils.js';
import './orders.css';

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  useDocumentTitle(`Your orders | ${APP_NAME}`);

  const loadOrders = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const result = await listOrders({ page, limit: 10 });
      if (requestId.current === activeRequest) {
        setOrders(result.orders || []);
        setPagination(result.pagination);
      }
    } catch (requestError) {
      if (requestId.current === activeRequest) {
        setError(getApiErrorMessage(requestError, 'Unable to load your orders.'));
      }
    } finally {
      if (requestId.current === activeRequest) setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadOrders(); }, 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadOrders]);

  return (
    <div className="container order-page">
      <PageIntro eyebrow="Account" title="Your orders" description="Review order status and payment details." />
      {isLoading ? <p role="status">Loading your orders...</p> : null}
      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadOrders}>Try again</button>
        </>
      ) : null}
      {!isLoading && !error && orders.length === 0 ? (
        <section className="card catalog-state">
          <h2>No orders yet</h2>
          <p className="muted">Orders you place will appear here.</p>
          <Link className="button button-primary" to="/products">Browse products</Link>
        </section>
      ) : null}
      {!isLoading && !error && orders.length > 0 ? (
        <>
          <div className="order-list">
            {orders.map((order) => (
              <article className="card order-card" key={order.id}>
                <div className="order-card-heading">
                  <div>
                    <h2><Link to={`/orders/${encodeURIComponent(order.id)}`}>{order.orderNumber}</Link></h2>
                    <p className="muted">Placed {formatDate(order.createdAt)}</p>
                  </div>
                  <strong>{formatMinorCurrency(order.totalMinor)}</strong>
                </div>
                <div className="order-card-meta">
                  <span>Payment: {order.paymentStatus}</span>
                  <span>Fulfillment: {order.fulfillmentStatus.replaceAll('_', ' ')}</span>
                  <span>{order.items.length} product line(s)</span>
                </div>
                <Link className="button button-secondary" to={`/orders/${encodeURIComponent(order.id)}`}>View order</Link>
              </article>
            ))}
          </div>
          {pagination ? (
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              disabled={isLoading}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
