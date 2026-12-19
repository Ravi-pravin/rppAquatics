import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getApiErrorMessage } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useWishlist } from '../hooks/useWishlist.js';

export default function WishlistButton({ productId, productName, onSuccess }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { addItem, removeItem, isLoading, isMutating, isSaved } = useWishlist();
  const location = useLocation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const saved = isSaved(productId);

  if (isAuthLoading) {
    return (
      <button className="button button-secondary" type="button" disabled>
        Loading wishlist...
      </button>
    );
  }

  if (!isAuthenticated) {
    return (
      <Link
        className="button button-secondary"
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
      >
        Log in to save
      </Link>
    );
  }

  const handleToggle = async () => {
    setMessage('');
    setError('');

    try {
      if (saved) {
        await removeItem(productId);
        const successMessage = `${productName} removed from your wishlist.`;
        setMessage(successMessage);
        onSuccess?.(successMessage);
      } else {
        await addItem(productId);
        const successMessage = `${productName} added to your wishlist.`;
        setMessage(successMessage);
        onSuccess?.(successMessage);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to update your wishlist.'));
    }
  };

  return (
    <div className="wishlist-button-control">
      <button
        className="button button-secondary"
        type="button"
        onClick={handleToggle}
        disabled={isLoading || isMutating}
        aria-pressed={saved}
        aria-label={`${saved ? 'Remove' : 'Add'} ${productName} ${saved ? 'from' : 'to'} wishlist`}
      >
        {isMutating ? 'Updating...' : saved ? 'Remove from wishlist' : 'Add to wishlist'}
      </button>
      {message ? <p className="form-message form-message-info" role="status">{message}</p> : null}
      {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
    </div>
  );
}
