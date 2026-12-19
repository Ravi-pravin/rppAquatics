# Orders API — Stage 1

All order endpoints require an authenticated user. Mutating requests use the
existing application-wide CSRF protection. Orders are always scoped to the
authenticated user; user IDs are never accepted from the client.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/orders` | Create an order from the current cart and reserve inventory. |
| `GET` | `/api/v1/orders` | Return the authenticated user's paginated order history. |
| `GET` | `/api/v1/orders/:id` | Return one of the authenticated user's orders. |

## Create an order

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
shipping charges, tax, and totals are not accepted as order data. The server
re-reads the authenticated user's cart and current products within a MongoDB
transaction, then calculates totals in integer paise (INR). Shipping and tax
are initially zero. Product prices and discounts must be nonnegative INR
amounts with no more than two decimal places; fractional-paise values are
rejected rather than rounded.

The transaction atomically reserves stock and stores immutable product and
shipping snapshots. Orders start with `paymentStatus: "pending"`,
`fulfillmentStatus: "awaiting_payment"`, and
`inventoryReservationStatus: "reserved"`. The reservation expires after 15
minutes. Creating an order does not clear the cart.

Repeating a request with the same idempotency key and same shipping address
returns the existing order. Reusing the key with a different address returns
`409 Conflict`. Use a new key for a new checkout attempt.

Payment is completed through the Razorpay Test Mode API described in
[`payments-api.md`](./payments-api.md). The customer callback is not trusted as
proof of payment: the server verifies its signature and fetches the provider
payment before committing the order. The cart is reduced only after verified
capture; failed or pending payments leave it unchanged.

The server runs an in-process reservation expiry scheduler. It checks a bounded
batch every minute, restores stock transactionally, and marks each reservation
released at most once. If a product was deleted before release, the order stays
reserved and the scheduler logs a reconciliation error; an operator must
manually compare the order's product snapshot with inventory records and
reconcile the missing quantity before resolving the reservation. Do not mark
the reservation released unless the stock adjustment has been verified.

`stockQuantity` represents currently available-to-sell inventory. Checkout
decrements it in the reservation transaction, and expiry release increments it
at most once. Admin stock edits use an expected stock value; if checkout or a
release changes stock after the admin loaded the product, the edit returns
`409 Conflict` and the admin must refresh before retrying.

If a reserved product has been deleted before release, the release transaction
aborts without restoring any line or changing the order's reservation state.
The reservation remains pending and requires manual inventory reconciliation;
it is never reported as fully restored when a line cannot be restored.

## History and order details

`GET /api/v1/orders?page=1&limit=20` supports pages of 1–50 orders, newest first.
Order details are available only to their owner; unknown and other users' IDs
both return `404`.

Responses omit internal idempotency data. Payment and fulfillment statuses are
read-only to customers. Payment status changes only after verified provider
events, and fulfillment advances through the admin-only order management API.
