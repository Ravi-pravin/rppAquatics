import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { listOrders } from '../api/orderApi.js';
import FormMessage from './FormMessage.jsx';
import Pagination from './Pagination.jsx';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency, formatOrderStatus } from '../utils/orderUtils.js';
import { formatPackBadge } from '../utils/packOptions.js';
import '../pages/orders.css';

const ORDER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'in_process', label: 'In process' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const EMPTY_MESSAGES = {
  all: {
    title: 'No orders yet',
    body: 'Orders you place will appear here.',
  },
  in_process: {
    title: 'No orders in process',
    body: 'New orders awaiting confirmation, packing, or delivery will appear here.',
  },
  delivered: {
    title: 'No delivered orders yet',
    body: 'Completed orders that have arrived will appear here.',
  },
  cancelled: {
    title: 'No cancelled orders',
    body: 'Any cancelled orders will appear here.',
  },
};

const getStatusToneClass = (status) => {
  if (status === 'delivered') return 'is-delivered';
  if (status === 'cancelled') return 'is-cancelled';
  return 'is-in-process';
};

const summarizeItems = (items = []) => {
  if (!items.length) return '';
  const visible = items.slice(0, 3).map((item) => {
    const packBadge = formatPackBadge(item.packOption, item.packLabel);
    return `${item.productName}${packBadge ? ` (${packBadge})` : ''} × ${item.quantity}`;
  });
  if (items.length > 3) {
    visible.push(`+${items.length - 3} more`);
  }
  return visible.join(', ');
};

export default function OrderHistorySection({
  heading = '',
  description = '',
  limit = 10,
  showViewAllLink = false,
  emptyBrowseCta = true,
}) {
  const [activeTab, setActiveTab] = useState('all');
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadOrders = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const params = activeTab === 'all' ? { page, limit } : { page, limit, statusGroup: activeTab };
      const result = await listOrders(params);
      if (requestId.current === activeRequest) {
        setOrders(result.orders || []);
        setPagination(result.pagination || null);
        if (result.counts) {
          setCounts(result.counts);
        }
      }
    } catch (requestError) {
      if (requestId.current === activeRequest) {
        setError(getApiErrorMessage(requestError, 'Unable to load your orders.'));
      }
    } finally {
      if (requestId.current === activeRequest) setIsLoading(false);
    }
  }, [activeTab, limit, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadOrders]);

  const handleSelectTab = (tabId) => {
    if (tabId === activeTab) return;
    setActiveTab(tabId);
    setPage(1);
  };

  const emptyState = EMPTY_MESSAGES[activeTab] || EMPTY_MESSAGES.all;

  return (
    <section
      className={heading ? 'cart-orders-section' : 'order-history-section'}
      aria-label={heading || 'Order history'}
    >
      {heading ? (
        <div className="cart-orders-header">
          <div>
            <h2>{heading}</h2>
            {description ? <p className="muted">{description}</p> : null}
          </div>
          {showViewAllLink ? (
            <Link className="button button-secondary" to="/orders">
              View all orders
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="order-tabs" role="tablist" aria-label="Filter orders by status">
        {ORDER_TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          const tabCount = counts?.[tab.id];

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={isSelected ? 'order-tab is-active' : 'order-tab'}
              onClick={() => handleSelectTab(tab.id)}
            >
              <span>{tab.label}</span>
              {typeof tabCount === 'number' ? (
                <span className="order-tab-count">{tabCount}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {isLoading ? <p role="status">Loading your orders...</p> : null}

      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadOrders}>
            Try again
          </button>
        </>
      ) : null}

      {!isLoading && !error && orders.length === 0 ? (
        <section className="card catalog-state">
          <h3>{emptyState.title}</h3>
          <p className="muted">{emptyState.body}</p>
          {emptyBrowseCta && activeTab === 'all' ? (
            <Link className="button button-primary" to="/products">
              Browse products
            </Link>
          ) : null}
        </section>
      ) : null}

      {!isLoading && !error && orders.length > 0 ? (
        <>
          <div className="order-list">
            {orders.map((order) => (
              <article className="card order-card" key={order.id}>
                <div className="order-card-heading">
                  <div>
                    <h3>
                      <Link to={`/orders/${encodeURIComponent(order.id)}`}>
                        {order.orderNumber}
                      </Link>
                    </h3>
                    <p className="muted">Placed {formatDate(order.createdAt)}</p>
                  </div>
                  <div className="order-card-right">
                    <span className={`order-status-pill ${getStatusToneClass(order.status)}`}>
                      {formatOrderStatus(order.status)}
                    </span>
                    <strong>{formatMinorCurrency(order.totalMinor)}</strong>
                  </div>
                </div>
                <div className="order-card-meta">
                  <span>{order.items.length} product line(s)</span>
                  {order.items.length > 0 ? (
                    <span className="order-items-preview">{summarizeItems(order.items)}</span>
                  ) : null}
                </div>
                <Link
                  className="button button-secondary"
                  to={`/orders/${encodeURIComponent(order.id)}`}
                >
                  View order
                </Link>
              </article>
            ))}
          </div>
          {pagination ? <Pagination pagination={pagination} onPageChange={setPage} /> : null}
        </>
      ) : null}
    </section>
  );
}
