import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { getOrder } from '../api/orderApi.js';
import { createPayment, verifyPayment } from '../api/paymentApi.js';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCart } from '../hooks/useCart.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency } from '../utils/orderUtils.js';
import { createIdempotencyKey, openRazorpayCheckout } from '../utils/razorpayCheckout.js';
import './orders.css';

export default function OrderDetailPage({ confirmation = false }) {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { refreshCart } = useCart();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);
  const paymentLock = useRef(false);
  const autoPaymentOrderId = useRef(null);

  useDocumentTitle(`${confirmation ? 'Order confirmation' : 'Order details'} | ${APP_NAME}`);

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

  const startPayment = useCallback(async () => {
    if (!order || paymentLock.current || isPaying) return;
    paymentLock.current = true;
    setIsPaying(true);
    setError('');
    setNotice('');

    try {
      const prepared = await createPayment(order.id, createIdempotencyKey());
      if (!prepared?.payment || !prepared?.attempt?.id) {
        throw new Error('The server did not prepare a payment attempt.');
      }
      const checkoutResult = await openRazorpayCheckout({
        payment: prepared.payment,
        prefill: { name: user?.name || '', email: user?.email || '' },
      });

      if (checkoutResult.type === 'dismissed') {
        setNotice('The payment window was closed. Your order remains available for payment.');
        return;
      }
      if (checkoutResult.type === 'failed') {
        setNotice('Razorpay reported a failed attempt. Payment status will update after server verification.');
        await loadOrder();
        return;
      }

      const providerResponse = checkoutResult.response;
      const result = await verifyPayment(order.id, {
        paymentAttemptId: prepared.attempt.id,
        providerOrderId: providerResponse.razorpay_order_id,
        providerPaymentId: providerResponse.razorpay_payment_id,
        signature: providerResponse.razorpay_signature,
      });

      await loadOrder();
      if (result?.order?.paymentStatus === 'paid') {
        setNotice('Payment verified. Your order is confirmed.');
        try {
          await refreshCart();
        } catch {
          setNotice('Payment verified. Your order is confirmed; refresh your cart to see the updated contents.');
        }
        navigate(`/orders/${encodeURIComponent(order.id)}/confirmation`, { replace: true });
      } else if (result?.order?.paymentStatus === 'failed') {
        setNotice('This payment attempt failed. Your reservation is still available; you can retry payment.');
      } else {
        setNotice('Payment is awaiting final confirmation. Your cart has not been cleared.');
      }
    } catch (requestError) {
      await loadOrder();
      setError(getApiErrorMessage(requestError, 'Unable to complete payment. You can retry from this order.'));
    } finally {
      paymentLock.current = false;
      setIsPaying(false);
    }
  }, [isPaying, loadOrder, navigate, order, refreshCart, user]);

  useEffect(() => {
    if (
      location.state?.launchPayment &&
      order?.id === id &&
      autoPaymentOrderId.current !== id
    ) {
      autoPaymentOrderId.current = id;
      void startPayment();
    }
  }, [id, location.state, order, startPayment]);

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

  const isPaid = order.paymentStatus === 'paid';
  const canRetry = ['pending', 'failed'].includes(order.paymentStatus) &&
    order.fulfillmentStatus === 'awaiting_payment';

  return (
    <div className="container order-page">
      <PageIntro
        eyebrow={confirmation ? 'Payment result' : 'Orders'}
        title={confirmation && isPaid ? 'Order confirmed' : order.orderNumber}
        description={confirmation && !isPaid
          ? 'Payment has not been confirmed yet. Your order details remain available below.'
          : `Placed ${formatDate(order.createdAt)}.`}
      />
      {error ? <FormMessage message={error} tone="error" /> : null}
      {notice ? <FormMessage message={notice} tone={isPaid ? 'success' : 'info'} /> : null}
      <div className="order-detail-grid">
        <section className="card order-detail-main">
          <div className="order-card-meta">
            <span>Payment: <strong>{order.paymentStatus}</strong></span>
            <span>Fulfillment: <strong>{order.fulfillmentStatus.replaceAll('_', ' ')}</strong></span>
            <span>Currency: INR</span>
          </div>
          <h2>Items</h2>
          <ul className="order-item-list">
            {order.items.map((item) => (
              <li className="order-item" key={item.productId}>
                {item.image?.url ? (
                  <img src={item.image.url} alt={item.image.altText || item.productName} />
                ) : <div className="order-item-placeholder" aria-hidden="true" />}
                <div>
                  <strong>{item.productName}</strong>
                  <span>SKU {item.sku} · Qty {item.quantity}</span>
                  <span>{formatMinorCurrency(item.unitPriceMinor)} each</span>
                </div>
                <strong>{formatMinorCurrency(item.lineTotalMinor)}</strong>
              </li>
            ))}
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
          {!isPaid && canRetry ? (
            <button className="button button-primary" type="button" onClick={startPayment} disabled={isPaying}>
              {isPaying ? 'Waiting for payment...' : order.paymentStatus === 'failed' ? 'Retry payment' : 'Pay now'}
            </button>
          ) : null}
          <button className="button button-secondary" type="button" onClick={loadOrder} disabled={isLoading || isPaying}>
            Refresh order status
          </button>
          {!isPaid && !canRetry ? (
            <p className="muted">This reservation is no longer available for payment. Contact support if you believe this is an error.</p>
          ) : null}
          <Link className="button button-secondary" to="/orders">View order history</Link>
        </aside>
      </div>
    </div>
  );
}
