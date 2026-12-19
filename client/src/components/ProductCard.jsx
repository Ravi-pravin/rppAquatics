import { Link } from 'react-router-dom';
import { formatPrice, getProductPrice, getStockLabel } from '../utils/catalog.js';
import AddToCartButton from './AddToCartButton.jsx';
import WishlistButton from './WishlistButton.jsx';

export default function ProductCard({ product, categoryName }) {
  const image = product?.images?.[0];
  const price = getProductPrice(product);
  const stock = getStockLabel(product);

  return (
    <article className="product-card">
      <Link className="product-card-media" to={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
        {image?.url ? (
          <img src={image.url} alt={image.altText || product.name} loading="lazy" />
        ) : (
          <div className="product-image-placeholder" aria-hidden="true">
            <span>RPP</span>
          </div>
        )}
        {product.isFeatured ? <span className="product-badge">Featured</span> : null}
      </Link>

      <div className="product-card-body">
        <p className="product-category-label">{categoryName || 'Aquatics'}</p>
        <h2 className="product-card-title">
          <Link to={`/products/${product.slug}`}>{product.name}</Link>
        </h2>

        <div className="product-price-row" aria-label="Price">
          <span className="product-price-current">{formatPrice(price.current)}</span>
          {price.hasDiscount ? (
            <span className="product-price-original">{formatPrice(price.original)}</span>
          ) : null}
        </div>

        <p className={`product-stock ${stock.inStock ? 'is-in-stock' : 'is-out-of-stock'}`}>
          {stock.label}
        </p>
        <AddToCartButton product={product} />
        <WishlistButton productId={product.id} productName={product.name} />
      </div>
    </article>
  );
}