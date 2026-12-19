import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getOrder, requestOrderRefund, updateOrderFulfillment } from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/errors.js';
import FormMessage from '../components/FormMessage.jsx';
import { formatDate } from '../utils/formatDate.js';
import { formatMinorCurrency, getNextFulfillmentStatus } from '../utils/orderUtils.js';
import { createIdempotencyKey } from '../utils/razorpayCheckout.js';
import './adminOrders.css';

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [isRefunding, setIsRefunding] = useState(false);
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

  const advanceFulfillment = async () => {
    const nextStatus = getNextFulfillmentStatus(order?.fulfillmentStatus);
    if (!nextStatus || isSaving) return;
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      setOrder(await updateOrderFulfillment(order.id, nextStatus));
      setNotice(`Fulfillment updated to ${nextStatus.replaceAll('_', ' ')}.`);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to update fulfillment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const submitRefund = async (event) => {
    event.preventDefault();
    if (!order || isRefunding) return;
    const normalizedAmount = refundAmount.trim();
    if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalizedAmount)) {
      setError('Enter a refund amount in rupees with no more than two decimal places.');
      return;
    }
    const [rupees, paise = ''] = normalizedAmount.split('.');
    const amountMinorBigInt = BigInt(rupees) * 100n + BigInt(paise.padEnd(2, '0'));
    if (amountMinorBigInt <= 0n || amountMinorBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
      setError('Refund amount is outside the supported range.');
      return;
    }

    setIsRefunding(true);
    setError('');
    setNotice('');
    try {
      const result = await requestOrderRefund(order.id, {
        amountMinor: Number(amountMinorBigInt),
        idempotencyKey: createIdempotencyKey(),
        reason: refundReason.trim(),
      });
      if (result?.order) setOrder(result.order);
      setNotice(
        result?.refund?.status === 'pending'
          ? 'Refund submitted. Payment status will update after Razorpay confirms it.'
          : `Refund request status: ${result?.refund?.status || 'unknown'}.`
      );
      if (result?.refund?.status === 'pending') {
        setRefundAmount('');
        setRefundReason('');
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to submit the refund request.'));
    } finally {
      setIsRefunding(false);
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

  const nextStatus = getNextFulfillmentStatus(order.fulfillmentStatus);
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
          <h3>Order and payment</h3>
          {order.paymentReconciliationRequired ? (
            <FormMessage
              message="A provider payment needs manual reconciliation. Payment status cannot be changed manually."
              tone="error"
            />
          ) : null}
          <dl className="admin-order-data">
            <dt>Payment status</dt><dd>{order.paymentStatus}</dd>
            <dt>Fulfillment status</dt><dd>{order.fulfillmentStatus.replaceAll('_', ' ')}</dd>
            <dt>Total</dt><dd>{formatMinorCurrency(order.totalMinor)}</dd>
            <dt>Subtotal</dt><dd>{formatMinorCurrency(order.subtotalMinor)}</dd>
            <dt>Shipping / tax</dt><dd>{formatMinorCurrency(order.shippingMinor)} / {formatMinorCurrency(order.taxMinor)}</dd>
          </dl>
          {order.paymentIssues?.length ? (
            <ul aria-label="Payment reconciliation events">
              {order.paymentIssues.map((issue, index) => (
                <li key={`${issue.status}-${issue.createdAt}-${index}`}>
                  {issue.status}: {issue.issue}
                </li>
              ))}
            </ul>
          ) : null}
          {nextStatus && ['paid', 'partially_refunded'].includes(order.paymentStatus) ? (
            <button className="button button-primary" type="button" onClick={advanceFulfillment} disabled={isSaving}>
              {isSaving ? 'Updating...' : `Mark as ${nextStatus.replaceAll('_', ' ')}`}
            </button>
          ) : null}
        </section>

        <section className="admin-panel">
          <h3>Refunds</h3>
          {order.refundReconciliationRequired ? (
            <FormMessage
              message="A refund needs provider reconciliation. New refund requests are disabled until its status is reviewed."
              tone="error"
            />
          ) : null}
          {order.refunds?.length ? (
            <ul aria-label="Refund history">
              {order.refunds.map((refund) => (
                <li key={refund.id}>
                  {formatMinorCurrency(refund.amountMinor)} · {refund.status}
                  {refund.reason ? ` · ${refund.reason}` : ''}
                  {refund.requestedBy?.name ? ` · requested by ${refund.requestedBy.name}` : ''}
                  {refund.failureCode ? ` · ${refund.failureCode}` : ''}
                </li>
              ))}
            </ul>
          ) : <p className="muted">No refund requests.</p>}
          {order.refundBalance ? (
            <p className="muted">
              Remaining refundable: {formatMinorCurrency(order.refundBalance.refundableAmountMinor)}
              {order.refundBalance.pendingRefundAmountMinor > 0
                ? ` (${formatMinorCurrency(order.refundBalance.pendingRefundAmountMinor)} pending)`
                : ''}
            </p>
          ) : null}
          {['paid', 'partially_refunded'].includes(order.paymentStatus) &&
          !order.paymentReconciliationRequired &&
          !order.refundReconciliationRequired &&
          order.refundBalance?.refundableAmountMinor > 0 ? (
            <form className="checkout-form" onSubmit={submitRefund}>
              <label>
                Refund amount (INR)
                <input
                  type="text"
                  inputMode="decimal"
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  placeholder="0.00"
                  maxLength={15}
                  required
                />
              </label>
              <label>
                Reason (optional)
                <input
                  type="text"
                  value={refundReason}
                  onChange={(event) => setRefundReason(event.target.value)}
                  maxLength={200}
                />
              </label>
              <button className="button button-secondary" type="submit" disabled={isRefunding}>
                {isRefunding ? 'Submitting refund...' : 'Request refund'}
              </button>
              <p className="muted">Refund requests are sent to Razorpay. The order status changes only after a verified provider event.</p>
            </form>
          ) : null}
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
                {order.items.map((item) => (
                  <tr key={item.productId}>
                    <td>{item.productName}</td>
                    <td>{item.sku}</td>
                    <td>{item.quantity}</td>
                    <td>{formatMinorCurrency(item.unitPriceMinor)}</td>
                    <td>{formatMinorCurrency(item.lineTotalMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-panel">
          <h3>Fulfillment history</h3>
          {order.fulfillmentHistory?.length ? (
            <ol>
              {order.fulfillmentHistory.map((entry, index) => (
                <li key={`${entry.toStatus}-${entry.changedAt}-${index}`}>
                  {entry.fromStatus.replaceAll('_', ' ')} → {entry.toStatus.replaceAll('_', ' ')}
                  {' '}· {entry.actor?.name || 'System'} · {formatDate(entry.changedAt)}
                </li>
              ))}
            </ol>
          ) : <p className="muted">No fulfillment changes recorded.</p>}
        </section>
      </div>
    </div>
  );
}
