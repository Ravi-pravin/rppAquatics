import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { useCart } from '../hooks/useCart.js';
import { useAuth } from '../hooks/useAuth.js';

export default function AddToCartButton({ product }) {
  const { isAuthenticated, user } = useAuth();
  const { addItem, isLoading: isCartLoading, isMutating } = useCart();
  const location = useLocation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const isAvailable = product?.isActive !== false && Number(product?.stockQuantity) > 0;

  const handleAdd = async () => {
    setMessage('');
    setError('');

    try {
      await addItem(product.id, 1);
      setMessage(`${product.name} added to your cart.`);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to add this product to your cart.'));
    }
  };

  if (!isAuthenticated) {
    return (
      <Link
        className="button button-secondary"
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
      >
        Log in to add
      </Link>
    );
  }

  if (user?.role === 'admin') {
    return null;
  }

  return (
    <div className="add-to-cart-control">
      <button
        className="button button-primary"
        type="button"
        onClick={handleAdd}
        disabled={!isAvailable || isCartLoading || isMutating}
      >
        {isMutating
          ? 'Adding...'
          : isCartLoading
            ? 'Loading cart...'
            : isAvailable
              ? 'Add to cart'
              : 'Out of stock'}
      </button>
      {message ? <p className="form-message form-message-info" role="status">{message}</p> : null}
      {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
    </div>
  );
}
