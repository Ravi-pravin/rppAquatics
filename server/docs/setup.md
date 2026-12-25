# Backend setup and environment

## Local API

1. Install dependencies with `npm install` in `server/`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to a development database (a replica set is required for MongoDB transactions; MongoDB Atlas M0 free tier supports transactions natively), and replace the example `JWT_SECRET` with a random value of at least 32 characters.
4. Start with `npm run dev`; the default API port is 5000.

Never use a production database for local development or automated tests. The test suite creates isolated in-memory MongoDB replica sets to support transaction tests.

## Development catalog seed

To insert the sample catalog into a local development database, set `NODE_ENV=development` and run:

```sh
npm run seed:dev-catalog -- --confirm-development-seed
```

The seed requires the MongoDB database name `rpp_aquatics_dev` and accepts only `mongodb://` URIs whose hostname is `localhost`, `127.0.0.1`, or `::1`.

## Environment variables

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`). |
| `PORT` | HTTP listener port. |
| `CLIENT_URL` | Allowed frontend origin for CORS. |
| `CORS_ALLOW_LOCALHOST` | Optional local-development origin allowance; keep disabled outside local development. |
| `MONGODB_URI` | MongoDB connection string. |
| `JWT_SECRET` | Private signing secret for access tokens; never expose or commit it. |
| `JWT_EXPIRES_IN` | Access-token expiry. |
| `JWT_ISSUER`, `JWT_AUDIENCE` | JWT validation context. |
| `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`, `COOKIE_SECURE` | Cookie deployment policy. Cross-site cookies require HTTPS and `SameSite=None`. |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | General API rate limit. |
| `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX` | Authentication endpoint rate limit. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional one-time inputs for `npm run create-admin`; do not store deployment credentials in source control. |

`server/.env.example` contains placeholders only.

## Tests

- `npm test` runs backend API, validation, and transaction tests using isolated ephemeral MongoDB replica sets.
- See [orders API](orders-api.md) and [admin API](admin-api.md) for order lifecycle details.
