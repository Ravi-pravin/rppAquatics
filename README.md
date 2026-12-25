# RPP Aquatics

A MERN e-commerce application for aquarium plants and supplies. It includes a React storefront, Express API, MongoDB persistence, cookie-based authentication, catalog, cart, payment-free order placement, and admin workflows.

## Technology

- MongoDB and Mongoose
- Node.js and Express 5
- React 19, Vite, React Router, Axios
- Zod request validation
- JWT access tokens in HttpOnly cookies with CSRF protection

## Local setup

Requirements: a supported Node.js/npm version and a development MongoDB replica set (local replica set or MongoDB Atlas M0 free tier). Never point local tests at production.

1. Install backend dependencies: `cd server && npm install`.
2. Copy `server/.env.example` to `server/.env` and configure development values (`MONGODB_URI` and a random 32+ character `JWT_SECRET`).
3. Start the API: `npm run dev` from `server/`.
4. Install client dependencies: `cd client && npm install`.
5. Copy `client/.env.example` to `client/.env.local`, set `VITE_API_BASE_URL=http://localhost:5000`, then run `npm run dev` from `client/`.
6. Open `http://localhost:5173`.

The backend defaults to port 5000 and the frontend to port 5173. Configure `CLIENT_URL` to the frontend origin.

Do not commit any `.env` file. Frontend `VITE_` variables are embedded in the public bundle and must never contain credentials.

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

Backend API tests use isolated in-memory MongoDB replica sets. They do not require or access the configured application database.

## Security and operational design

- Customer records and orders are scoped by authenticated user; admin APIs enforce server-side roles.
- Unsafe browser requests use CSRF protection in addition to HttpOnly cookies.
- Prices and order totals are computed and validated on the server from stored records.
- Placing an order deducts stock and clears the cart atomically in one MongoDB transaction; orders start in `pending` status without an online payment step.
- Cancelling an order before delivery restores stock atomically in the same transaction.

## Switching images to ImageKit

All storefront and admin image rendering goes through one helper (`client/src/utils/imageUrl.js`) backed by `VITE_IMAGE_BASE_URL`. Full `https://` URLs continue to work as-is, while relative paths like `/products/betta.jpg` automatically resolve against `VITE_IMAGE_BASE_URL`.

To switch product and category images to ImageKit:

1. **Upload images**: Upload your images (e.g., from `assets/images/`) to your free ImageKit Media Library (such as `/products/betta.jpg`).
2. **Set `VITE_IMAGE_BASE_URL`**: Set `VITE_IMAGE_BASE_URL=https://ik.imagekit.io/<your_imagekit_id>` in `client/.env.local` (and in your `develop` / `production` hosting environment variables) and rebuild/redeploy the client.
3. **Update image paths in the admin panel**: In **Admin → Products** and **Admin → Categories**, enter either the full ImageKit URL or the relative path (e.g., `/products/betta.jpg`) for each item.

Brand, browser tab icon (favicon & `apple-touch-icon`), and editorial visuals resolved via `SITE_IMAGE_PATHS` in `client/src/utils/imageUrl.js` (when `VITE_IMAGE_BASE_URL` is unset, the UI falls back to CSS gradients/monograms and an inline green-circle `R` SVG favicon):

| Visual | ImageKit path |
| --- | --- |
| Logo & Favicon (`apple-touch-icon`) | `/rppProducts/aquarium/logo.jpg` |
| Hero | `/rppProducts/aquarium/hero.jpeg` |
| Inspiration | `/rppProducts/plants/lily.webp` |

## Documentation

- [Deployment & 3-environment promotion guide](DEPLOYMENT.md)
- [Backend setup and environment reference](server/docs/setup.md)
- [Authentication API](server/docs/auth-api.md)
- [Cart API](server/docs/cart-api.md)
- [Orders API](server/docs/orders-api.md)
- [Admin API](server/docs/admin-api.md)
