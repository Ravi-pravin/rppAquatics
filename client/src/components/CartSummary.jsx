import { Link } from 'react-router-dom';
import { formatPrice } from '../utils/catalog.js';

export default function CartSummary({ cart, isMutating, onClear }) {
  return (
    <aside className="card cart-summary" aria-labelledby="cart-summary-title">
      <h2 id="cart-summary-title">Order summary</h2>
      <dl>
        <div>
          <dt>Items</dt>
          <dd>{cart.itemCount}</dd>
        </div>
        <div className="cart-summary-total">
          <dt>Subtotal</dt>
          <dd>{formatPrice(cart.subtotal)}</dd>
        </div>
      </dl>
      <p className="muted">Subtotal uses current product prices. Shipping and taxes are not included.</p>
      {cart.items.length > 0 ? (
        <Link
          className="button button-primary"
          to="/checkout"
          aria-disabled={isMutating}
          tabIndex={isMutating ? -1 : undefined}
          onClick={(event) => {
            if (isMutating) event.preventDefault();
          }}
        >
          Continue to checkout
        </Link>
      ) : null}
      <button
        className="button button-secondary"
        type="button"
        onClick={onClear}
        disabled={isMutating || cart.items.length === 0}
      >
        Clear cart
      </button>
    </aside>
  );
}
