import { useState } from 'react';
import { formatPrice } from '../utils/catalog.js';
import { resolveImageUrl } from '../utils/imageUrl.js';

export default function CartItem({ item, isMutating, onUpdate, onRemove }) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const image = item.product?.image;
  const canAdjustQuantity = Boolean(item.product?.isActive && item.product.stockQuantity > 0);
  const maxQuantity = Math.min(item.product?.stockQuantity ?? 99, 99);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextQuantity = Number(quantity);

    if (!Number.isInteger(nextQuantity) || nextQuantity < 1) return;
    await onUpdate(item.productId, nextQuantity);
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
        <h2>{item.product?.name || 'Unavailable product'}</h2>
        {item.product?.slug ? <p className="muted">{item.product.slug}</p> : null}
        {item.isAvailable ? (
          <p className="cart-item-price">{formatPrice(item.unitPrice)} each</p>
        ) : (
          <p className="cart-item-unavailable" role="status">{item.availabilityNote}</p>
        )}
      </div>

      <div className="cart-item-actions">
        <form className="cart-quantity-form" onSubmit={handleSubmit}>
          <label htmlFor={`quantity-${item.productId}`}>Quantity</label>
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
