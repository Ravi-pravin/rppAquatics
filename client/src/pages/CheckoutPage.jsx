import { useContext, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { createOrder } from '../api/orderApi.js';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { AuthContext } from '../context/authContext.js';
import { useCart } from '../hooks/useCart.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { createIdempotencyKey } from '../utils/orderUtils.js';
import { APP_NAME } from '../utils/constants.js';
import { formatPrice } from '../utils/catalog.js';
import { formatPackBadge } from '../utils/packOptions.js';

const buildInitialAddress = (user) => ({
  recipientName: user?.name || '',
  phone: user?.phone || '',
  addressLine1: user?.address?.addressLine1 || '',
  addressLine2: user?.address?.addressLine2 || '',
  city: user?.address?.city || '',
  state: user?.address?.state || '',
  postalCode: user?.address?.postalCode || '',
  countryCode: user?.address?.countryCode || 'IN',
});

export default function CheckoutPage() {
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const user = auth?.user;
  const { cart, isLoading, error: cartError, refreshCart } = useCart();
  const [draftAddress, setDraftAddress] = useState(null);
  const address = draftAddress ?? buildInitialAddress(user);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const checkoutRequest = useRef(null);
  const submissionLock = useRef(false);
  const allItemsAvailable = Boolean(
    cart?.items?.length && cart.items.every((item) => item.isAvailable)
  );

  useDocumentTitle(`Checkout | ${APP_NAME}`);

  const updateAddress = (event) => {
    const { name, value } = event.target;
    setDraftAddress((current) => ({
      ...(current ?? buildInitialAddress(user)),
      [name]: value,
    }));
  };

  const submitCheckout = async (event) => {
    event.preventDefault();
    if (submissionLock.current) return;
    submissionLock.current = true;
    setIsSubmitting(true);
    setError('');

    const shippingAddress = Object.fromEntries(
      Object.entries(address).map(([field, value]) => [field, value.trim()])
    );
    const serializedAddress = JSON.stringify(shippingAddress);
    if (checkoutRequest.current?.address !== serializedAddress) {
      checkoutRequest.current = {
        address: serializedAddress,
        idempotencyKey: createIdempotencyKey(),
      };
    }

    try {
      const order = await createOrder({
        idempotencyKey: checkoutRequest.current.idempotencyKey,
        shippingAddress,
      });
      if (!order?.id) throw new Error('The server did not return the created order.');
      await refreshCart().catch(() => {});
      navigate(`/orders/${encodeURIComponent(order.id)}/confirmation`, {
        replace: true,
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to place your order.'));
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="container"><p role="status">Loading your cart...</p></div>;
  }

  return (
    <div className="container order-page">
      <PageIntro
        eyebrow="Checkout"
        title="Shipping details"
        description="Your order total is calculated from current server-side product prices."
      />
      {cartError ? <FormMessage message={cartError} tone="error" /> : null}
      <FormMessage message={error} tone="error" />
      {!cart?.items?.length ? (
        <section className="card catalog-state">
          <h2>Your cart is empty</h2>
          <p className="muted">Add products before starting checkout.</p>
          <Link className="button button-primary" to="/products">Browse products</Link>
        </section>
      ) : (
        <div className="checkout-layout">
          <form className="card checkout-form" onSubmit={submitCheckout}>
            <h2>Delivery address</h2>
            <div className="checkout-fields">
              <label>
                Recipient name
                <input name="recipientName" value={address.recipientName} onChange={updateAddress} required minLength={2} maxLength={100} autoComplete="name" />
              </label>
              <label>
                Phone
                <input name="phone" type="tel" value={address.phone} onChange={updateAddress} required minLength={7} maxLength={30} autoComplete="tel" />
              </label>
              <label className="checkout-field-wide">
                Address line 1
                <input name="addressLine1" value={address.addressLine1} onChange={updateAddress} required minLength={3} maxLength={200} autoComplete="address-line1" />
              </label>
              <label className="checkout-field-wide">
                Address line 2 (optional)
                <input name="addressLine2" value={address.addressLine2} onChange={updateAddress} maxLength={200} autoComplete="address-line2" />
              </label>
              <label>
                City
                <input name="city" value={address.city} onChange={updateAddress} required minLength={2} maxLength={100} autoComplete="address-level2" />
              </label>
              <label>
                State
                <input name="state" value={address.state} onChange={updateAddress} required minLength={2} maxLength={100} autoComplete="address-level1" />
              </label>
              <label>
                Postal code
                <input name="postalCode" value={address.postalCode} onChange={updateAddress} required minLength={2} maxLength={20} autoComplete="postal-code" />
              </label>
              <label>
                Country code
                <input name="countryCode" value={address.countryCode} onChange={updateAddress} required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" autoComplete="country" />
              </label>
            </div>
            {!allItemsAvailable ? (
              <FormMessage
                message="Update or remove unavailable cart items before checkout."
                tone="error"
              />
            ) : null}
            <button className="button button-primary" type="submit" disabled={isSubmitting || !allItemsAvailable}>
              {isSubmitting ? 'Placing order...' : 'Place order'}
            </button>
            <p className="muted">Shipping and tax are currently ₹0.00. Your order will be placed with Pending status and payment will be arranged separately.</p>
          </form>

          <aside className="card order-summary">
            <h2>Order summary</h2>
            <ul>
              {cart.items.map((item) => {
                const packBadge = formatPackBadge(item.packOption, item.packLabel);
                return (
                  <li key={item.productId}>
                    <span>
                      {item.product?.name || 'Unavailable product'}
                      {packBadge ? ` (${packBadge})` : ''} × {item.quantity}
                    </span>
                    <strong>{formatPrice(item.lineTotal)}</strong>
                  </li>
                );
              })}
            </ul>
            <dl>
              <div><dt>Subtotal</dt><dd>{formatPrice(cart.subtotal)}</dd></div>
              <div><dt>Shipping</dt><dd>₹0.00</dd></div>
              <div><dt>Tax</dt><dd>₹0.00</dd></div>
              <div className="order-summary-total"><dt>Total</dt><dd>{formatPrice(cart.subtotal)}</dd></div>
            </dl>
          </aside>
        </div>
      )}
    </div>
  );
}
