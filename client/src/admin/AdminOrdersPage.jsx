import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { listOrders } from '../api/adminApi.js';
import FormMessage from '../components/FormMessage.jsx';
import Pagination from '../components/Pagination.jsx';
import { formatDate } from '../utils/formatDate.js';
import {
  ORDER_STATUSES,
  formatMinorCurrency,
  formatOrderStatus,
} from '../utils/orderUtils.js';
import './adminOrders.css';

const INITIAL_FILTERS = {
  search: '',
  status: 'all',
};

export default function AdminOrdersPage() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadOrders = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const result = await listOrders({ ...filters, page, limit: 20 });
      if (requestId.current === activeRequest) {
        setOrders(result.orders || []);
        setPagination(result.pagination);
      }
    } catch (requestError) {
      if (requestId.current === activeRequest) {
        setError(getApiErrorMessage(requestError, 'Unable to load orders.'));
      }
    } finally {
      if (requestId.current === activeRequest) setIsLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadOrders(); }, 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadOrders]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, search: searchInput.trim() }));
  };

  const updateFilter = (event) => {
    const { name, value } = event.target;
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  };

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Store management</p>
          <h2>Orders</h2>
          <p className="muted">Search orders, review customer details, and update order status.</p>
        </div>
        <button className="button button-secondary" type="button" onClick={loadOrders} disabled={isLoading}>
          Refresh
        </button>
      </div>

      <form className="admin-toolbar" onSubmit={submitSearch}>
        <div className="form-field">
          <label htmlFor="admin-order-search">Order or customer</label>
          <input id="admin-order-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} />
        </div>
        <div className="form-field">
          <label htmlFor="admin-order-status">Order status</label>
          <select id="admin-order-status" name="status" value={filters.status} onChange={updateFilter}>
            <option value="all">All statuses</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>{formatOrderStatus(status)}</option>
            ))}
          </select>
        </div>
        <button className="button button-primary" type="submit">Search</button>
      </form>

      {isLoading ? <p role="status">Loading orders...</p> : null}
      {!isLoading && error ? (
        <>
          <FormMessage message={error} tone="error" />
          <button className="button button-secondary" type="button" onClick={loadOrders}>Try again</button>
        </>
      ) : null}
      {!isLoading && !error && orders.length === 0 ? (
        <p className="admin-empty-state">No orders match these filters.</p>
      ) : null}
      {!isLoading && !error && orders.length > 0 ? (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table admin-orders-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.orderNumber}</td>
                    <td>{order.customer?.name || 'Customer unavailable'}</td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td>{formatMinorCurrency(order.totalMinor)}</td>
                    <td>{formatOrderStatus(order.status)}</td>
                    <td><Link to={`/admin/orders/${encodeURIComponent(order.id)}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination ? (
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
