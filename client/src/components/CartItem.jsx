import { useState } from 'react';
import { formatPrice } from '../utils/catalog.js';
import { resolveImageUrl } from '../utils/imageUrl.js';
import {
  FISH_PACK_OPTIONS,
  formatPackBadge,
  getPackUnits,
  isFishCategory,
} from '../utils/packOptions.js';

export default function CartItem({ item, isMutating, onUpdate, onRemove }) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const image = item.product?.image;
  const packOption = item.packOption || 'single';
  const packUnits = item.packUnits || getPackUnits(packOption);
  const packBadge = formatPackBadge(packOption, item.packLabel);
  const isFish = isFishCategory(null, item.product?.categorySlug);
  const stockQuantity = item.product?.stockQuantity ?? 0;
  const maxQuantity = Math.max(1, Math.min(Math.floor(stockQuantity / packUnits) || 1, 99));
  const canAdjustQuantity = Boolean(item.product?.isActive && stockQuantity >= packUnits);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextQuantity = Number(quantity);

    if (!Number.isInteger(nextQuantity) || nextQuantity < 1) return;
    await onUpdate(item.productId, nextQuantity, packOption);
  };

  const handlePackChange = async (event) => {
    const nextPack = event.target.value;
    const nextUnits = getPackUnits(nextPack);
    const maxForNextPack = Math.max(1, Math.floor(stockQuantity / nextUnits));
    const clampedQuantity = Math.min(item.quantity, maxForNextPack);
    await onUpdate(item.productId, clampedQuantity, nextPack);
  };

  return (
    <article className="cart-item">
      <div className="cart-item-image">
        {image?.url ? (
          <img src={resolveImageUrl(image.url)} alt={image.altText || item.product.name} />
        ) : (
          <span aria-hidden="true">RPP</span>
        )}
      </div>

      <div className="cart-item-details">
        <h2>
          {item.product?.name || 'Unavailable product'}
          {packBadge ? <span className="pack-badge">{packBadge}</span> : null}
        </h2>
        {item.product?.slug ? <p className="muted">{item.product.slug}</p> : null}
        {isFish && item.product?.isActive ? (
          <label className="cart-pack-field">
            <span>Option</span>
            <select
              className="cart-pack-select"
              value={packOption}
              onChange={handlePackChange}
              disabled={isMutating}
            >
              {FISH_PACK_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  disabled={stockQuantity < opt.units}
                >
                  {opt.label} ({opt.detail})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {item.isAvailable ? (
          <p className="cart-item-price">
            {formatPrice(item.unitPrice)} {packUnits > 1 ? `per ${packOption}` : 'each'}
          </p>
        ) : (
          <p className="cart-item-unavailable" role="status">{item.availabilityNote}</p>
        )}
      </div>

      <div className="cart-item-actions">
        <form className="cart-quantity-form" onSubmit={handleSubmit}>
          <label htmlFor={`quantity-${item.productId}`}>
            {packUnits > 1 ? 'Sets' : 'Quantity'}
          </label>
          <input
            id={`quantity-${item.productId}`}
            type="number"
            min="1"
            max={maxQuantity}
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={!canAdjustQuantity || isMutating}
          />
          <button
            className="button button-secondary cart-update-button"
            type="submit"
            disabled={
              !canAdjustQuantity ||
              isMutating ||
              !Number.isInteger(Number(quantity)) ||
              Number(quantity) < 1 ||
              Number(quantity) > maxQuantity ||
              Number(quantity) === item.quantity
            }
          >
            Update
          </button>
        </form>

        <p className="cart-item-total">
          {item.isAvailable ? formatPrice(item.lineTotal) : 'Not included in subtotal'}
        </p>
        <button
          className="text-button"
          type="button"
          onClick={() => onRemove(item.productId)}
          disabled={isMutating}
        >
          Remove
        </button>
      </div>
    </article>
  );
}
