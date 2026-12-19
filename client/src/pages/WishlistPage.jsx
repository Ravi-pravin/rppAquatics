import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageIntro from '../components/PageIntro.jsx';
import WishlistItem from '../components/WishlistItem.jsx';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { APP_NAME } from '../utils/constants.js';

export default function WishlistPage() {
  const {
    wishlist,
    isLoading,
    isMutating,
    error,
    refreshWishlist,
    clear,
  } = useWishlist();
  const [success, setSuccess] = useState('');

  useDocumentTitle(`Your wishlist | ${APP_NAME}`);

  useEffect(() => {
    refreshWishlist().catch(() => {});
  }, [refreshWishlist]);

  const handleClear = async () => {
    setSuccess('');
    try {
      await clear();
      setSuccess('Your wishlist has been cleared.');
    } catch {
      // WishlistProvider exposes the API error in its error state.
    }
  };

  return (
    <div className="container">
      <PageIntro
        eyebrow="Saved products"
        title="Your wishlist"
        description="Keep track of products you may want to come back to."
      />

      {isLoading ? (
        <div className="card catalog-state" role="status" aria-live="polite">
          <p>Loading your wishlist...</p>
        </div>
      ) : null}

      {!isLoading && error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
      {!isLoading && success ? <p className="form-message form-message-info" role="status">{success}</p> : null}

      {!isLoading && wishlist?.items?.length === 0 ? (
        <section className="card catalog-state wishlist-empty">
          <h2>Your wishlist is empty</h2>
          <p className="muted">Save products from the catalog to find them here later.</p>
          <Link className="button button-primary" to="/products">Browse products</Link>
        </section>
      ) : null}

      {!isLoading && wishlist?.items?.length > 0 ? (
        <section className="wishlist-content" aria-label="Saved products">
          <div className="wishlist-list">
            {wishlist.items.map((item) => (
              <WishlistItem
                key={item.productId}
                item={item}
                onSuccess={(message) => setSuccess(message)}
              />
            ))}
          </div>
          <button
            className="button button-secondary wishlist-clear-button"
            type="button"
            onClick={handleClear}
            disabled={isMutating}
          >
            Clear wishlist
          </button>
        </section>
      ) : null}

      {!isLoading && error ? (
        <button
          className="button button-secondary"
          type="button"
          onClick={() => refreshWishlist().catch(() => {})}
          disabled={isLoading}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
