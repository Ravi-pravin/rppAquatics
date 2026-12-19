import { Link } from 'react-router-dom';
import { formatPrice, getProductPrice } from '../utils/catalog.js';
import WishlistButton from './WishlistButton.jsx';

export default function WishlistItem({ item, onSuccess }) {
  const product = item.product;
  const image = product?.images?.[0];
  const price = getProductPrice(product);
  const isActive = Boolean(product?.isActive);

  return (
    <article className="wishlist-item">
      <div className="wishlist-item-image">
        {image?.url ? (
          <img src={image.url} alt={image.altText || product.name} />
        ) : (
          <span aria-hidden="true">RPP</span>
        )}
      </div>

      <div className="wishlist-item-details">
        <h2>
          {isActive && product?.slug ? (
            <Link to={`/products/${product.slug}`}>{product.name}</Link>
          ) : (
            product?.name || 'Deleted product'
          )}
        </h2>
        {price.current !== undefined && price.current !== null ? (
          <p className="wishlist-item-price">
            {formatPrice(price.current)}
            {price.hasDiscount ? (
              <span className="product-price-original">{formatPrice(price.original)}</span>
            ) : null}
          </p>
        ) : null}
        {item.availabilityNote ? (
          <p className="wishlist-item-unavailable" role="status">{item.availabilityNote}</p>
        ) : null}
      </div>

      <div className="wishlist-item-actions">
        <WishlistButton
          productId={item.productId}
          productName={product?.name || 'Product'}
          onSuccess={onSuccess}
        />
      </div>
    </article>
  );
}
