# Shopping Cart API

All cart endpoints require an authenticated user. State-changing requests use the same
HttpOnly authentication cookie and CSRF headers as the authentication API.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/cart` | Retrieve the current user's cart (creates an empty cart if needed). |
| `POST` | `/api/v1/cart/items` | Add a product. Body: `{ "productId": "<id>", "quantity": 1 }`. |
| `PATCH` | `/api/v1/cart/items/:productId` | Set an item's quantity. Body: `{ "quantity": 2 }`. |
| `DELETE` | `/api/v1/cart/items/:productId` | Remove an item. |
| `DELETE` | `/api/v1/cart` | Clear the current user's cart. |

Quantities must be whole numbers from 1 through 99 and cannot exceed current stock.
Products must exist, be active, and be in stock when adding or changing quantities.
Duplicate product entries are rejected. Product names, availability, and prices in
cart responses come from current product records; client-supplied prices and totals
are ignored.

Successful responses use the standard API envelope and return `data.cart`, including
the cart items, item count, unique item count, and subtotal. Unavailable products
already in a cart remain visible so the user can remove them; they are excluded from
the subtotal. Each item reports an `availabilityStatus` of `available`, `insufficient_stock`,
`out_of_stock`, `inactive`, or `deleted`, allowing the client to explain the issue and
offer quantity reduction when the product is active and has some stock remaining.
