import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { useCart } from '../hooks/useCart.js';
import { useAuth } from '../hooks/useAuth.js';
import { getPackOptionMeta, getPackUnits } from '../utils/packOptions.js';

export default function AddToCartButton({ product, packOption = 'single' }) {
  const { isAuthenticated, user } = useAuth();
  const { cart, addItem, updateItem, isLoading: isCartLoading, isMutating } = useCart();
  const location = useLocation();
  const [isSubmittingThis, setIsSubmittingThis] = useState(false);
  const [error, setError] = useState('');

  const requiredStock = getPackUnits(packOption);
  const stockQuantity = Number(product?.stockQuantity) || 0;
  const isAvailable = product?.isActive !== false && stockQuantity >= requiredStock;
  const cartEntry = cart?.items?.find((item) => item.productId === product?.id) || null;
  const inCartPack = cartEntry?.packOption || 'single';
  const isInCartWithSamePack = Boolean(cartEntry && inCartPack === packOption);
  const canSwitchPack = Boolean(cartEntry && inCartPack !== packOption && updateItem);
  const packMeta = getPackOptionMeta(packOption);

  const handleAdd = async () => {
    setError('');
    setIsSubmittingThis(true);

    try {
      await addItem(product.id, 1, packOption);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to add this product to your cart.'));
    } finally {
      setIsSubmittingThis(false);
    }
  };

  const handleSwitchPack = async () => {
    if (!cartEntry || !updateItem) return;
    setError('');
    setIsSubmittingThis(true);

    try {
      const maxSets = Math.max(1, Math.floor(stockQuantity / requiredStock));
      const nextQuantity = Math.min(cartEntry.quantity, maxSets);
      await updateItem(product.id, nextQuantity, packOption);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to update this cart item.'));
    } finally {
      setIsSubmittingThis(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <Link
        className="button button-secondary"
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
      >
        Sign in to add
      </Link>
    );
  }

  if (user?.role === 'admin') {
    return null;
  }

  if (isInCartWithSamePack) {
    return (
      <div className="add-to-cart-control">
        <Link className="button button-in-cart" to="/cart">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <span>Added to cart</span>
        </Link>
      </div>
    );
  }

  if (canSwitchPack) {
    return (
      <div className="add-to-cart-control">
        <button
          className="button button-secondary"
          type="button"
          onClick={handleSwitchPack}
          disabled={!isAvailable || isCartLoading || isMutating}
        >
          {isSubmittingThis ? 'Updating...' : `Update to ${packMeta.label}`}
        </button>
        {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="add-to-cart-control">
      <button
        className="button button-primary"
        type="button"
        onClick={handleAdd}
        disabled={!isAvailable || isCartLoading || isMutating}
      >
        {isSubmittingThis
          ? 'Adding...'
          : isCartLoading
            ? 'Loading cart...'
            : isAvailable
              ? 'Add to cart'
              : stockQuantity > 0
                ? 'Insufficient stock'
                : 'Out of stock'}
      </button>
      {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
    </div>
  );
}
