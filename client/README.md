# RPP Aquatics Client

React 19 storefront and administration UI built with Vite.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL` to the backend origin (normally `http://localhost:5000`).
3. Start the backend, then run `npm run dev`.

The client uses credentialed requests for the HttpOnly authentication cookie and obtains/refreshes the CSRF token for unsafe requests. The Vite development server defaults to `http://localhost:5173`. When `VITE_API_BASE_URL` is omitted in development, the client sends API requests to `http://localhost:5000`. Production builds fail unless `VITE_API_BASE_URL` is set to the intended API origin; this value is public configuration, not a secret.

## Validation

- `npm test` — Node-based utility and state tests.
- `npm run test:ui` — Vitest/Testing Library UI tests.
- `npm run lint` — ESLint.
- `npm run build` — production bundle.

## Application routes

Customer routes include catalog, cart, checkout, wishlist, and order history/details. Admin routes are protected in the UI and must also be authorized by the backend. The UI restriction is not a security boundary.

See the root project README and `server/docs/` for full setup, API, payment, webhook, and refund details.
