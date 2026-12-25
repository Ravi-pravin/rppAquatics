# Orders API

All order endpoints require an authenticated `customer` user (`admin` users receive `403`, guests receive `401`). Mutating requests use the
application-wide CSRF protection. Orders are always scoped to the authenticated
user; user IDs are never accepted from the client.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/orders` | Place an order from the current cart, deduct inventory, and clear the cart in one transaction. |
| `GET` | `/api/v1/orders` | Return the authenticated user's paginated order history. |
| `GET` | `/api/v1/orders/:id` | Return one of the authenticated user's orders. |

## Place an order

The request body must contain an idempotency key and a shipping address:

```json
{
  "idempotencyKey": "checkout-request-4f2bcbcf-4e84-4b79-9bd1",
  "shippingAddress": {
    "recipientName": "Customer Name",
    "phone": "+91 98765 43210",
    "addressLine1": "12 Example Road",
    "addressLine2": "",
    "city": "Example City",
    "state": "Example State",
    "postalCode": "123456",
    "countryCode": "IN"
  }
}
```

The request is strict: client-provided product IDs, prices, discounts, quantities,
shipping charges, tax, status, and totals are rejected. The server re-reads the
authenticated user's cart and current products within a MongoDB transaction,
calculates totals in integer paise (INR), atomically deducts `stockQuantity`,
creates the order with `status: "pending"`, and clears the cart in the same
transaction.

Repeating a request with the same idempotency key and same shipping address
returns the existing order. Reusing the key with a different address returns
`409 Conflict`.

## Order status lifecycle

Orders follow a strict status lifecycle controlled by admins:

`pending` → `confirmed` → `processing` → `shipped` → `delivered`

An order can also transition to `cancelled` from any non-delivered status
(`pending`, `confirmed`, `processing`, `shipped`). Cancelling an order restores
its product stock atomically in the same MongoDB transaction.

Legacy orders created under the previous schema (`fulfillmentStatus` /
`paymentStatus`) are safely mapped on read and filter without deleting them.

## History and order details

`GET /api/v1/orders?page=1&limit=20` supports pages of 1–50 orders, newest first.
Order details are available only to their owner; unknown and other users' IDs
both return `404`.
