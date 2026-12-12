# Authentication API Reference

Base path: `/api/v1/auth`

All responses use the project envelope:

```json
{
  "success": true,
  "message": "Human readable message",
  "data": {}
}
```

Errors:

```json
{
  "success": false,
  "message": "Human readable message"
}
```

Validation errors add an `errors` array:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "password", "message": "Password must be at least 8 characters" }]
}
```

## Cookies

Successful login sets two cookies:

| Cookie | HttpOnly | Purpose |
| --- | --- | --- |
| `rpp_access_token` | Yes | Signed JWT used to authenticate requests. Never readable by JavaScript. |
| `rpp_csrf` | No | Double-submit CSRF token. Must be echoed in the `X-CSRF-Token` header. |

Both cookies use `SameSite=Lax`, `Path=/` and `Secure` in production. The auth
cookie lifetime matches `JWT_EXPIRES_IN`.

JWTs are **only** stored in the HttpOnly cookie. Never store them in
`localStorage` or `sessionStorage`.

For a cross-site deployment (frontend and API on different registrable
domains):

```env
NODE_ENV=production
COOKIE_SAME_SITE=none
COOKIE_SECURE=true
```

`SameSite=None` requires HTTPS. Leave `COOKIE_DOMAIN` unset for a host-only
cookie on the API domain; set it (for example `.example.com`) only when the
cookie must be shared across subdomains. The API's CORS config allows
credentials and only the configured `CLIENT_URL` origin.

## CSRF protection

Cookie-authenticated state-changing endpoints (`POST`, `PUT`, `PATCH`,
`DELETE`) require all of the following:

1. If the browser sends `Origin` or `Referer`, it must match `CLIENT_URL`.
2. `X-Requested-With: XMLHttpRequest` must be present. Cross-site HTML forms
   cannot set this header.
3. When the auth cookie is present, `X-CSRF-Token` must equal the `rpp_csrf`
   cookie value (double-submit).

Example `fetch` for an authenticated state change:

```js
const csrfToken = document.cookie
  .split('; ')
  .find((entry) => entry.startsWith('rpp_csrf='))
  ?.split('=')[1];

await fetch('https://rpp-aquatics-api.onrender.com/api/v1/auth/logout', {
  method: 'POST',
  credentials: 'include',
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
    'X-CSRF-Token': csrfToken,
  },
});
```

Login and registration do not require the double-submit token because no auth
cookie exists yet, but they still require the trusted origin and custom header.
Call `GET /api/v1/auth/csrf` at any time to (re)issue the CSRF cookie.

## POST /api/v1/auth/register

Creates a `customer` account. Public registration can never create an admin.
Supplying `role` other than `customer` is rejected.

Request:

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "StrongPass123!"
}
```

Password rules: at least 8 characters and at most 72 UTF-8 bytes (bcrypt
limit). Passwords are hashed with bcrypt and never returned or logged.

Success `201`:

```json
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "user": {
      "id": "665f1c2b9f1b2c0012a34567",
      "name": "Asha Rao",
      "email": "asha@example.com",
      "role": "customer",
      "isActive": true,
      "createdAt": "2025-01-01T00:00:00.000Z",
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  }
}
```

Errors: `400` validation or role escalation, `409` duplicate email, `429` rate
limited.

Registration does not log the user in. Call login afterwards.

## POST /api/v1/auth/login

Request:

```json
{
  "email": "asha@example.com",
  "password": "StrongPass123!"
}
```

Success `200` sets the auth and CSRF cookies and returns the safe user:

```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {
    "user": {
      "id": "665f1c2b9f1b2c0012a34567",
      "name": "Asha Rao",
      "email": "asha@example.com",
      "role": "customer",
      "isActive": true,
      "createdAt": "2025-01-01T00:00:00.000Z",
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  }
}
```

Failure `401` always returns the same message for unknown email, wrong
password and inactive accounts:

```json
{
  "success": false,
  "message": "Invalid email or password"
}
```

## GET /api/v1/auth/me

Requires the auth cookie. Returns the current safe user. No password hash is
ever selected or serialized.

Success `200`:

```json
{
  "success": true,
  "message": "Authenticated user retrieved",
  "data": {
    "user": {
      "id": "665f1c2b9f1b2c0012a34567",
      "name": "Asha Rao",
      "email": "asha@example.com",
      "role": "customer",
      "isActive": true,
      "createdAt": "2025-01-01T00:00:00.000Z",
      "updatedAt": "2025-01-01T00:00:00.000Z"
    }
  }
}
```

Missing, invalid or expired token: `401` with `"Authentication required"`.

## POST /api/v1/auth/logout

Authenticated state change, so CSRF rules apply when the auth cookie is
present. Clears both cookies with the same attributes used to set them and is
idempotent.

Success `200`:

```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

## GET /api/v1/auth/csrf

Issues (or rotates) the readable CSRF cookie and returns the token. Safe
method, no authentication required.

```json
{
  "success": true,
  "message": "CSRF token issued",
  "data": { "csrfToken": "..." }
}
```

## Admin provisioning

There is no HTTP endpoint for creating admins. Use the CLI script:

```powershell
cd C:\Users\pravi\OneDrive\Desktop\rppAquatics\server

$env:ADMIN_NAME = 'Site Administrator'
$env:ADMIN_EMAIL = 'admin@example.com'
$securePassword = Read-Host -AsSecureString 'Enter the admin password'
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password

npm run create-admin

Remove-Item Env:\ADMIN_PASSWORD, Env:\ADMIN_EMAIL, Env:\ADMIN_NAME
```

The script validates the values, connects with the existing database layer,
hashes the password through the User model and creates an `admin` account only
if the email does not exist. If an account already exists it never changes its
role or password, so the command is safe to re-run. It never prints the
password or JWT secret.

Do not commit admin credentials. `server/.env` is git-ignored.

## Rate limiting

The general API limiter applies to every request. In addition, login and
registration share a stricter limiter controlled by:

```env
AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=20
```

Exceeding it returns `429` with `"Too many authentication attempts, please try
again later."`.
