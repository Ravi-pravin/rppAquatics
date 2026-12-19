# Admin API

All `/api/v1/admin` routes require an authenticated user with the `admin` role.
The application-wide CSRF middleware also applies to every state-changing request.
Successful responses use the standard API envelope.

## Dashboard

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/dashboard` | Product, category, customer, and order totals/status counts. |

These metrics are database counts. They do not present cart totals as revenue.

## Admin listings

The admin listings return active and inactive records and support `page`,
`limit` (1–50), `search`, and `status` (`all`, `active`, or `inactive`).

| Method | Path | Additional query/response details |
| --- | --- | --- |
| `GET` | `/api/v1/admin/products` | Optional `category` and validated `sort`; supports product text search. |
| `GET` | `/api/v1/admin/categories` | Validated `sort`; each category includes product and active-product reference counts. |
| `GET` | `/api/v1/admin/customers` | Validated `sort`; searches safe name and email fields. |
| `GET` | `/api/v1/admin/customers/:id` | Safe customer fields only. |
| `PATCH` | `/api/v1/admin/customers/:id/status` | Body: `{ "isActive": boolean }`. Only customer accounts can be updated; roles cannot be changed here. |

Customer responses omit password credentials and authentication material.
Public registration continues to assign the customer role only.

## Existing product and category management

Product and category writes reuse the existing role-protected endpoints and
their Zod validation and business rules:

| Resource | Create | Update | Delete |
| --- | --- | --- | --- |
| Products | `POST /api/v1/products` | `PATCH /api/v1/products/:id` | `DELETE /api/v1/products/:id` |
| Categories | `POST /api/v1/categories` | `PATCH /api/v1/categories/:id` | `DELETE /api/v1/categories/:id` |

When a product PATCH changes `stockQuantity`, it must also provide
`expectedStockQuantity`, the stock value originally loaded by the form. The
server applies the edit only if the stored value still matches; otherwise it
returns `409 Conflict` so a stale admin form cannot overwrite checkout or
reservation-release changes. Price and discount values accept at most two
decimal places in INR.

Category deletion remains blocked while any product references that category.
Category deactivation remains blocked while an active product references it.

## Orders dependency

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/orders` | Paginated orders; supports `page`, `limit` (1–50), `search`, `paymentStatus`, and `fulfillmentStatus`. |
| `GET` | `/api/v1/admin/orders/:id` | Order snapshots, customer/shipping details, fulfillment history, and payment-reconciliation warnings. |
| `PATCH` | `/api/v1/admin/orders/:id/fulfillment` | Advance one validated fulfillment transition with an audit entry. |
| `POST` | `/api/v1/admin/orders/:id/refunds` | Request a provider refund for a verified captured payment. |

Fulfillment can advance from `processing` to `shipped`, then `delivered`.
Orders enter `processing` only after verified payment. Payment success and
refunds cannot be set by an administrator; they are controlled by verified
provider events. Admins may initiate refund requests, but order payment status
changes only after a verified Razorpay refund event. A reconciliation warning
blocks a new refund request until the provider state is reviewed.

For Razorpay Test Mode setup, webhook event handling, and payment retry
behavior, see [`payments-api.md`](./payments-api.md). Reservation expiry runs
automatically in the server process; missing-product reconciliation is described
in [`orders-api.md`](./orders-api.md).
