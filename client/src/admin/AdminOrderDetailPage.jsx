import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getOrder, updateOrderStatus } from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import FormMessage from '../components/FormMessage.jsx';
import { formatDate } from '../utils/formatDate.js';
import { formatPackBadge } from '../utils/packOptions.js';
import {
  canCancelOrder,
  formatMinorCurrency,
  formatOrderStatus,
  getNextOrderStatus,
} from '../utils/orderUtils.js';
import './adminOrders.css';

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);

  const loadOrder = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const currentOrder = await getOrder(id);
      if (requestId.current === activeRequest) setOrder(currentOrder);
    } catch (requestError) {
      if (requestId.current === activeRequest) {
        setError(getApiErrorMessage(requestError, 'Unable to load this order.'));
      }
    } finally {
      if (requestId.current === activeRequest) setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadOrder(); }, 0);
    return () => {
      window.clearTimeout(timer);
      requestId.current += 1;
    };
  }, [loadOrder]);

  const applyStatusUpdate = async (targetStatus) => {
    if (!order || !targetStatus || isSaving) return;
    if (
      targetStatus === 'cancelled' &&
      !window.confirm(`Cancel order ${order.orderNumber} and restore its stock?`)
    ) {
      return;
    }

    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      setOrder(await updateOrderStatus(order.id, targetStatus));
      setNotice(
        targetStatus === 'cancelled'
          ? 'Order cancelled and inventory restored.'
          : `Order status updated to ${formatOrderStatus(targetStatus)}.`
      );
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to update order status.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <p role="status">Loading order details...</p>;
  if (!order) {
    return (
      <>
        <FormMessage message={error || 'Order not found.'} tone="error" />
        <button className="button button-secondary" type="button" onClick={loadOrder}>Try again</button>
      </>
    );
  }

  const nextStatus = getNextOrderStatus(order.status);
  const cancellable = canCancelOrder(order.status);

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow"><Link to="/admin/orders">Orders</Link></p>
          <h2>{order.orderNumber}</h2>
          <p className="muted">Placed {formatDate(order.createdAt)}</p>
        </div>
        <Link className="button button-secondary" to="/admin/orders">Back to orders</Link>
      </div>

      <FormMessage message={error} tone="error" />
      <FormMessage message={notice} tone="success" />
      <div className="admin-order-detail-grid">
        <section className="admin-panel">
          <h3>Order status</h3>
          <dl className="admin-order-data">
            <dt>Current status</dt><dd>{formatOrderStatus(order.status)}</dd>
            <dt>Total</dt><dd>{formatMinorCurrency(order.totalMinor)}</dd>
            <dt>Subtotal</dt><dd>{formatMinorCurrency(order.subtotalMinor)}</dd>
            <dt>Shipping / tax</dt><dd>{formatMinorCurrency(order.shippingMinor)} / {formatMinorCurrency(order.taxMinor)}</dd>
          </dl>
          <div className="admin-form-actions">
            {nextStatus ? (
              <button
                className="button button-primary"
                type="button"
                onClick={() => applyStatusUpdate(nextStatus)}
                disabled={isSaving}
              >
                {isSaving ? 'Updating...' : `Mark as ${nextStatus}`}
              </button>
            ) : null}
            {cancellable ? (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => applyStatusUpdate('cancelled')}
                disabled={isSaving}
              >
                Cancel order
              </button>
            ) : null}
          </div>
        </section>

        <section className="admin-panel">
          <h3>Customer and shipping</h3>
          {order.customer ? (
            <p>{order.customer.name}<br /><a href={`mailto:${order.customer.email}`}>{order.customer.email}</a></p>
          ) : <p className="muted">Customer record unavailable.</p>}
          <address className="admin-order-address">
            {order.shippingAddress.recipientName}<br />
            {order.shippingAddress.phone}<br />
            {order.shippingAddress.addressLine1}<br />
            {order.shippingAddress.addressLine2 ? <>{order.shippingAddress.addressLine2}<br /></> : null}
            {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br />
            {order.shippingAddress.countryCode}
          </address>
        </section>

        <section className="admin-panel admin-order-products">
          <h3>Product snapshots</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>SKU</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
              <tbody>
                {order.items.map((item) => {
                  const packBadge = formatPackBadge(item.packOption, item.packLabel);
                  return (
                    <tr key={item.productId}>
                      <td>
                        {item.productName}
                        {packBadge ? <span className="pack-badge">{packBadge}</span> : null}
                      </td>
                      <td>{item.sku}</td>
                      <td>{item.quantity}</td>
                      <td>{formatMinorCurrency(item.unitPriceMinor)}</td>
                      <td>{formatMinorCurrency(item.lineTotalMinor)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-panel">
          <h3>Status history</h3>
          {order.statusHistory?.length ? (
            <ol>
              {order.statusHistory.map((entry, index) => (
                <li key={`${entry.toStatus}-${entry.changedAt}-${index}`}>
                  {formatOrderStatus(entry.fromStatus)} → {formatOrderStatus(entry.toStatus)}
                  {' '}· {entry.actor?.name || 'System'} · {formatDate(entry.changedAt)}
                </li>
              ))}
            </ol>
          ) : <p className="muted">No status changes recorded.</p>}
        </section>
      </div>
    </div>
  );
}
