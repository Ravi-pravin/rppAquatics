import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { getOrder } from '../api/orderApi.js';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency, formatOrderStatus } from '../utils/orderUtils.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { formatPackBadge } from '../utils/packOptions.js';
import './orders.css';

export default function OrderDetailPage({ confirmation = false }) {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  useDocumentTitle(`${confirmation ? 'Order placed' : 'Order details'} | ${APP_NAME}`);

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

  if (isLoading) {
    return <div className="container"><p role="status">Loading order...</p></div>;
  }

  if (error && !order) {
    return (
      <div className="container order-page">
        <PageIntro eyebrow="Orders" title="Order details" />
        <FormMessage message={error} tone="error" />
        <button className="button button-secondary" type="button" onClick={loadOrder}>Try again</button>
      </div>
    );
  }
  if (!order) return null;

  return (
    <div className="container order-page">
      <PageIntro
        eyebrow={confirmation ? 'Order placed' : 'Orders'}
        title={confirmation ? 'Order received' : order.orderNumber}
        description={
          confirmation
            ? `Order ${order.orderNumber} has been placed on ${formatDate(order.createdAt)}.`
            : `Placed ${formatDate(order.createdAt)}.`
        }
      />
      {error ? <FormMessage message={error} tone="error" /> : null}
      {confirmation ? (
        <FormMessage
          message={`Your order has been placed with status: ${formatOrderStatus(order.status)}.`}
          tone="success"
        />
      ) : null}
      <div className="order-detail-grid">
        <section className="card order-detail-main">
          <div className="order-card-meta">
            <span>Order: <strong>{order.orderNumber}</strong></span>
            <span>Status: <strong>{formatOrderStatus(order.status)}</strong></span>
            <span>Currency: INR</span>
          </div>
          <h2>Items</h2>
          <ul className="order-item-list">
            {order.items.map((item) => {
              const packBadge = formatPackBadge(item.packOption, item.packLabel);
              return (
                <li className="order-item" key={item.productId}>
                  {item.image?.url ? (
                    <img src={resolveImageUrl(item.image.url)} alt={item.image.altText || item.productName} />
                  ) : <div className="order-item-placeholder" aria-hidden="true" />}
                  <div>
                    <strong>
                      {item.productName}
                      {packBadge ? <span className="pack-badge">{packBadge}</span> : null}
                    </strong>
                    <span>SKU {item.sku} · Qty {item.quantity}</span>
                    <span>{formatMinorCurrency(item.unitPriceMinor)} each</span>
                  </div>
                  <strong>{formatMinorCurrency(item.lineTotalMinor)}</strong>
                </li>
              );
            })}
          </ul>
          <dl className="order-totals">
            <div><dt>Subtotal</dt><dd>{formatMinorCurrency(order.subtotalMinor)}</dd></div>
            <div><dt>Shipping</dt><dd>{formatMinorCurrency(order.shippingMinor)}</dd></div>
            <div><dt>Tax</dt><dd>{formatMinorCurrency(order.taxMinor)}</dd></div>
            <div className="order-summary-total"><dt>Total</dt><dd>{formatMinorCurrency(order.totalMinor)}</dd></div>
          </dl>
        </section>

        <aside className="card order-detail-aside">
          <h2>Shipping address</h2>
          <address>
            {order.shippingAddress.recipientName}<br />
            {order.shippingAddress.phone}<br />
            {order.shippingAddress.addressLine1}<br />
            {order.shippingAddress.addressLine2 ? <>{order.shippingAddress.addressLine2}<br /></> : null}
            {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br />
            {order.shippingAddress.countryCode}
          </address>
          <button className="button button-secondary" type="button" onClick={loadOrder} disabled={isLoading}>
            Refresh order status
          </button>
          <Link className="button button-secondary" to="/orders">View order history</Link>
        </aside>
      </div>
    </div>
  );
}
