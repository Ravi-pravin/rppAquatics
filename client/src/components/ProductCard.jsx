import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatPrice, getProductPrice, getStockLabel } from '../utils/catalog.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import { FISH_PACK_OPTIONS, getPackUnits, isFishCategory } from '../utils/packOptions.js';
import AddToCartButton from './AddToCartButton.jsx';

export default function ProductCard({ product, categoryName }) {
  const [packOption, setPackOption] = useState('single');
  const image = product?.images?.[0];
  const price = getProductPrice(product);
  const stock = getStockLabel(product);
  const description = product?.description?.trim();
  const showFishPacks = isFishCategory(categoryName);
  const activePack = showFishPacks ? packOption : 'single';
  const packUnits = getPackUnits(activePack);
  const stockQuantity = Number(product?.stockQuantity) || 0;
  const displayCurrentPrice = price.current * packUnits;
  const displayOriginalPrice = price.hasDiscount ? price.original * packUnits : null;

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
        <span className="product-badge">{categoryName || 'Aquatics'}</span>
      </Link>

      <div className="product-card-body">
        <h3 className="product-card-title">
          <Link to={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        {description ? <p className="product-card-description">{description}</p> : null}

        {showFishPacks ? (
          <div className="pack-selector" role="group" aria-label={`Pack option for ${product.name}`}>
            {FISH_PACK_OPTIONS.map((option) => {
              const disabled = stockQuantity > 0 && stockQuantity < option.units;
              const isSelected = activePack === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={isSelected ? 'pack-option-btn is-selected' : 'pack-option-btn'}
                  aria-pressed={isSelected}
                  disabled={disabled}
                  title={disabled ? `Requires ${option.units} fish in stock` : `${option.label} (${option.detail})`}
                  onClick={() => setPackOption(option.id)}
                >
                  {option.compactLabel}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="product-card-meta-row">
          <div className="product-price-row" aria-label="Price">
            <span className="product-price-current">{formatPrice(displayCurrentPrice)}</span>
            {displayOriginalPrice !== null ? (
              <span className="product-price-original">{formatPrice(displayOriginalPrice)}</span>
            ) : null}
          </div>
          <p className={`product-stock ${stock.inStock ? 'is-in-stock' : 'is-out-of-stock'}`}>
            {stock.label}
          </p>
        </div>

        <AddToCartButton product={product} packOption={activePack} />
      </div>
    </article>
  );
}
