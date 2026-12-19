# RPP Aquatics

A MERN e-commerce portfolio application for aquarium plants and supplies. It includes a React storefront, Express API, MongoDB persistence, cookie-based authentication, catalog/cart/wishlist, inventory reservations, customer orders, Razorpay Test Mode payments, refunds, and admin workflows.

## Technology

- MongoDB and Mongoose
- Node.js and Express 5
- React 19, Vite, React Router, Axios
- Zod request validation
- JWT access tokens in HttpOnly cookies with CSRF protection
- Razorpay Test Mode provider integration

## Local setup

Requirements: a supported Node.js/npm version and a development MongoDB database. Never point local tests at production.

1. Install backend dependencies: `cd server && npm install`.
2. Copy `server/.env.example` to `server/.env` and configure only development values. Use a development/test database, a random JWT secret, and Razorpay **Test Mode** credentials only. The server rejects non-test Razorpay key IDs.
3. Start the API: `npm run dev` from `server/`.
4. Install client dependencies: `cd client && npm install`.
5. Copy `client/.env.example` to `client/.env.local`, set `VITE_API_BASE_URL=http://localhost:5000`, then run `npm run dev` from `client/`.
6. Open `http://localhost:5173`.

The backend defaults to port 5000 and the frontend to port 5173. Configure `CLIENT_URL` to the frontend origin. Cross-site deployments require HTTPS and compatible secure-cookie/SameSite settings; configure CORS and cookies for the actual deployment origins rather than enabling broad origins.

Do not commit either `.env` file. Frontend `VITE_` variables are embedded in the public bundle and must never contain credentials.

## Test and build

Run from the repository root:

```powershell
npm --prefix server test
npm --prefix client test
npm --prefix client run test:ui
npm --prefix client run lint
npm --prefix client run build
git diff --check
```

Backend API tests use isolated in-memory MongoDB replica sets. They do not require or access the configured application database. Provider interactions are mocked in automated payment/refund tests.

## Security and operational design

- Customer records and orders are scoped by authenticated user; admin APIs enforce server-side roles.
- Unsafe browser requests use CSRF protection in addition to HttpOnly cookies.
- Prices, order totals, payment amounts, and refund limits are computed/validated on the server from stored records.
- Inventory is reserved transactionally for 15 minutes. An in-process expiry worker releases expired reservations transactionally; it is not a durable external job queue.
- Razorpay order creation and refund initiation are server-side. Payment/refund completion is based on provider verification and signed raw-body webhooks, not browser redirects.
- Refund initiation is restricted to admins and bounded by captured funds less prior refund reservations.

The application has not been externally verified against Razorpay Test Mode credentials. Configure a Test Mode webhook and perform a manual test walkthrough before relying on the provider integration. Provider ambiguity and missing-product inventory reconciliation require operator review.

## Documentation

- [Backend setup and environment reference](server/docs/setup.md)
- [Authentication API](server/docs/auth-api.md)
- [Cart API](server/docs/cart-api.md)
- [Wishlist API](server/docs/wishlist-api.md)
- [Orders and inventory API](server/docs/orders-api.md)
- [Payments and refunds API](server/docs/payments-api.md)
- [Admin API](server/docs/admin-api.md)

## Current limitations and readiness

- Shipping and tax are fixed at zero until explicitly configured.
- The expiry worker is in-process; multi-instance deployments need a distributed scheduler/lease strategy before scaling horizontally.
- Payment/refund provider behavior has automated mocked coverage but still requires manual Razorpay Test Mode verification.
- Automated tests and a successful build do not constitute a production security review or deployment certification. This repository should be treated as a development/portfolio project until deployment-specific security, monitoring, recovery, and provider verification are completed.
- The original root static storefront files are retained separately from the React client.
