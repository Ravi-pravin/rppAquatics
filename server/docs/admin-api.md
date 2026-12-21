# Admin API

All `/api/v1/admin` routes require an authenticated user with the `admin` role.
The application-wide CSRF middleware applies to every state-changing request.
Successful responses use the standard API envelope.

## Dashboard

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/dashboard` | Database-aggregated inventory summary (active products only for stock units, out-of-stock, low-stock 1–5, plus low/out-of-stock product list), stock purchase totals & 5 most recent purchases, and order status counts (including legacy status mapping). |

## Admin listings

The admin listings return active and inactive records and support `page`,
`limit` (1–50), `search`, and `status` (`all`, `active`, or `inactive`).

| Method | Path | Additional query/response details |
| --- | --- | --- |
| `GET` | `/api/v1/admin/products` | Optional `category` and validated `sort`; supports product text search. |
| `GET` | `/api/v1/admin/categories` | Validated `sort`; each category includes product and active-product reference counts. |

Public registration assigns the `customer` role only.

## Product and category management

| Resource | Create | Update | Delete |
| --- | --- | --- | --- |
| Products | `POST /api/v1/products` | `PATCH /api/v1/products/:id` | `DELETE /api/v1/products/:id` |
| Categories | `POST /api/v1/categories` | `PATCH /api/v1/categories/:id` | `DELETE /api/v1/categories/:id` |

When a product `PATCH` changes `stockQuantity`, it must also provide
`expectedStockQuantity`. Product deletion is blocked while active orders
(`pending`, `confirmed`, `processing`, `shipped`) reference the product.

## Order management

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/orders` | Paginated orders; supports `page`, `limit` (1–50), `search`, and `status`. |
| `GET` | `/api/v1/admin/orders/:id` | Order snapshots, customer/shipping details, and status history. |
| `PATCH` | `/api/v1/admin/orders/:id/status` | Advance order status (`pending` → `confirmed` → `processing` → `shipped` → `delivered`) or cancel before delivery (atomically restores stock). |

## Stock purchases

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/stock-purchases` | Paginated purchase ledger; supports `page`, `limit` (1–50), and `product` filter. |
| `POST` | `/api/v1/admin/stock-purchases` | Record a supplier stock purchase for an active product and atomically increment `stockQuantity` in one transaction. |

Stock purchases are append-only (no edit or delete endpoints). Money is stored as integer paise (`unitCostMinor`, `totalCostMinor`).
