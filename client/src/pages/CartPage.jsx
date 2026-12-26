import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CartItem from '../components/CartItem.jsx';
import CartSummary from '../components/CartSummary.jsx';
import OrderHistorySection from '../components/OrderHistorySection.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { useCart } from '../hooks/useCart.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';

export default function CartPage() {
  const {
    cart,
    isLoading,
    isMutating,
    error,
    refreshCart,
    updateItem,
    removeItem,
    clear,
  } = useCart();
  const [success, setSuccess] = useState('');

  useDocumentTitle(`Your cart | ${APP_NAME}`);

  useEffect(() => {
    refreshCart().catch(() => {});
  }, [refreshCart]);

  const performAction = async (action, message) => {
    setSuccess('');

    try {
      await action();
      setSuccess(message);
    } catch {
      // CartProvider exposes the API error in its error state.
    }
  };

  return (
    <div className="container">
      <PageIntro
        eyebrow="Shopping"
        title="Your cart"
        description="Review your selected products and quantities."
      />

      {isLoading ? (
        <div className="card catalog-state" role="status" aria-live="polite">
          <p>Loading your cart...</p>
        </div>
      ) : null}

      {!isLoading && error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
      {!isLoading && success ? <p className="form-message form-message-info" role="status">{success}</p> : null}

      {!isLoading && cart?.items?.length === 0 ? (
        <section className="card catalog-state cart-empty">
          <h2>Your cart is empty</h2>
          <p className="muted">Browse the catalog and add products you would like to keep here.</p>
          <Link className="button button-primary" to="/products">Browse products</Link>
        </section>
      ) : null}

      {!isLoading && cart?.items?.length > 0 ? (
        <div className="cart-layout">
          <section className="cart-items" aria-label="Cart items">
            {cart.items.map((item) => (
              <CartItem
                key={`${item.productId}-${item.packOption || 'single'}-${item.quantity}`}
                item={item}
                isMutating={isMutating}
                onUpdate={(productId, quantity, packOption) =>
                  performAction(
                    () => updateItem(productId, quantity, packOption),
                    'Cart updated.'
                  )
                }
                onRemove={(productId) =>
                  performAction(() => removeItem(productId), 'Item removed from your cart.')
                }
              />
            ))}
          </section>
          <CartSummary
            cart={cart}
            isMutating={isMutating}
            onClear={() => performAction(clear, 'Your cart has been cleared.')}
          />
        </div>
      ) : null}

      {!isLoading && error ? (
        <button
          className="button button-secondary"
          type="button"
          onClick={() => refreshCart().catch(() => {})}
          disabled={isLoading}
        >
          Try again
        </button>
      ) : null}

      <OrderHistorySection
        heading="Your order history"
        description="Track orders in process before arrival, delivered orders, and cancelled orders."
        limit={5}
        showViewAllLink
        emptyBrowseCta={false}
      />
    </div>
  );
}
