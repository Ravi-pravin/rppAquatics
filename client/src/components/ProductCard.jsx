import { Link } from 'react-router-dom';
import { formatPrice, getProductPrice, getStockLabel } from '../utils/catalog.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import AddToCartButton from './AddToCartButton.jsx';

export default function ProductCard({ product, categoryName }) {
  const image = product?.images?.[0];
  const price = getProductPrice(product);
  const stock = getStockLabel(product);
  const description = product?.description?.trim();

  return (
    <article className="product-card">
      <Link
        className="product-card-media"
        to={`/products/${product.slug}`}
        aria-label={`View ${product.name}`}
      >
        {image?.url ? (
          <img
            src={resolveImageUrl(image.url)}
            alt={image.altText || product.name}
            loading="lazy"
          />
        ) : (
          <div className="product-image-placeholder" aria-hidden="true">
            <span>RPP</span>
          </div>
        )}
        {product.isFeatured ? <span className="product-badge">Featured</span> : null}
      </Link>

      <div className="product-card-body">
        <p className="product-category-label">{categoryName || 'Aquatics'}</p>
        <h3 className="product-card-title">
          <Link to={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        {description ? <p className="product-card-description">{description}</p> : null}

        <div className="product-card-meta-row">
          <div className="product-price-row" aria-label="Price">
            <span className="product-price-current">{formatPrice(price.current)}</span>
            {price.hasDiscount ? (
              <span className="product-price-original">{formatPrice(price.original)}</span>
            ) : null}
          </div>
          <p className={`product-stock ${stock.inStock ? 'is-in-stock' : 'is-out-of-stock'}`}>
            {stock.label}
          </p>
        </div>

        <AddToCartButton product={product} />
      </div>
    </article>
  );
}
