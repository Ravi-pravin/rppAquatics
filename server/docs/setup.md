# Backend setup and environment

## Local API

1. Install dependencies with `npm install` in `server/`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to a development database, and replace the example `JWT_SECRET` with a random value of at least 32 characters.
4. Start with `npm run dev`; the default API port is 5000.

Never use a production database for local development or automated tests. The test suite creates isolated in-memory MongoDB replica sets to support transaction tests.

## Development catalog seed

To insert the sample catalog into a local development database, set `NODE_ENV=development` and run:

```sh
npm run seed:dev-catalog -- --confirm-development-seed
```

The seed requires the MongoDB database name `rpp_aquatics_dev` and accepts only `mongodb://` URIs whose hostname is `localhost`, `127.0.0.1`, or `::1`. It rejects `mongodb+srv` URIs and all remote hosts, including MongoDB Atlas, even when the database name matches. Do not use a local port-forward or proxy to a production database.

Existing categories are skipped by slug, and existing products are skipped by SKU. The script inserts missing records only; it does not update or delete existing records. A failure partway through may leave some records inserted. Rerunning the command skips matching existing categories and products and continues with missing records.

## Environment variables

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Runtime environment. |
| `PORT` | HTTP listener port. |
| `CLIENT_URL` | Allowed frontend origin for CORS. |
| `CORS_ALLOW_LOCALHOST` | Optional local-development origin allowance; keep disabled outside local development. |
| `MONGODB_URI` | Development/test MongoDB connection string. |
| `JWT_SECRET` | Private signing secret for access tokens; never expose or commit it. |
| `JWT_EXPIRES_IN` | Access-token expiry. |
| `JWT_ISSUER`, `JWT_AUDIENCE` | JWT validation context. |
| `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`, `COOKIE_SECURE` | Cookie deployment policy. Cross-site cookies require HTTPS and `SameSite=None`. |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | General API rate limit. |
| `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX` | Authentication endpoint rate limit. |
| `RAZORPAY_KEY_ID` | Public Razorpay **Test Mode** key ID (`rzp_test_...`). |
| `RAZORPAY_KEY_SECRET` | Private Razorpay Test Mode API/signature secret. Server only. |
| `RAZORPAY_WEBHOOK_SECRET` | Private webhook signing secret configured in the Razorpay Test Mode dashboard. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional one-time inputs for `npm run create-admin`; do not store deployment credentials in source control. |

`server/.env.example` contains placeholders only. Razorpay live keys are not supported by this application code path.

## Tests and operational notes

- `npm test` runs backend API, validation, transaction, payment, refund, and scheduler tests.
- Tests use mocked provider calls and isolated ephemeral MongoDB replica sets.
- The reservation expiry scheduler is process-local and prevents overlapping executions within one process. It is not a distributed lock for multiple server replicas.
- Reconcile reservations manually if a reserved order references a deleted product: the scheduler logs the failed release and leaves the reservation for operator investigation rather than marking it released without restoring stock.
- A provider timeout can leave an attempt/refund requiring reconciliation. Do not manually mark payment/refund success; compare the provider dashboard/webhook state with internal records.

See [orders API](orders-api.md) and [payments API](payments-api.md) for lifecycle and webhook details.
