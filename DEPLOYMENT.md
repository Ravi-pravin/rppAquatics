# Deployment Guide — RPP Aquatics

This guide covers the free 3-environment workflow (**local → develop → production**) using:
- **Database**: MongoDB Atlas M0 Free Tier (two separate Atlas projects: one for `develop`, one for `production`)
- **Backend API**: Render Free Web Service (two separate services: `develop` and `production`)
- **Frontend + Edge Proxy**: Cloudflare Pages Free (two separate projects: `develop` and `production`)
- **Images (when ready)**: ImageKit Free Plan

Every service is **\$0/month**. Never commit `.env` files, database URIs, JWT secrets, or Basic Auth passwords to Git.

---

## Free-Tier Limits & What to Expect

| Service | Free-Tier Limits | Important Operational Note |
|---|---|---|
| **MongoDB Atlas M0** | 512 MB storage, shared RAM/vCPU, 500 connections, replica set included (transactions work). 1 M0 cluster per Atlas project. | Create **two separate Atlas projects** (free) so `develop` and `production` each have their own isolated M0 cluster. |
| **Render Web Service (Free)** | 512 MB RAM, 0.1 CPU, 750 free instance hours/month per workspace, 100 GB bandwidth/month. | **Spins down after 15 minutes of inactivity.** The first request after sleep takes **30–50 seconds** (cold start) while the server wakes up. Subsequent requests are fast. Spinning down also keeps both services well under 750 active hours/month. |
| **Cloudflare Pages (Free)** | Unlimited static bandwidth, 500 builds/month, 100,000 Pages Functions requests/day, commercial use allowed. | Runs our free `/api/*` reverse proxy (`client/functions/api/[[path]].js`) and `develop`-only Basic Auth + `noindex` middleware (`client/functions/_middleware.js`). |
| **ImageKit (Free)** | 20 GB bandwidth/month, 20 GB storage. | Used later via `VITE_IMAGE_BASE_URL` (see `README.md`). |

---

## How Auth Cookies & CSRF Work Through the Proxy

On both `develop` and `production`, the React frontend sets `VITE_API_BASE_URL=/` so all API requests go to `/api/v1/...` on the **same origin** as the Cloudflare Pages site:

1. Browser calls `https://<your-pages-domain>/api/v1/auth/login` with `Origin: https://<your-pages-domain>`, `X-Requested-With: XMLHttpRequest`, and `X-CSRF-Token`.
2. `client/functions/api/[[path]].js` forwards the request to Render (`API_ORIGIN`), preserving `Cookie`, `Origin`, `Referer`, `X-CSRF-Token`, and `X-Requested-With`, while **stripping the `Authorization` header** so `develop` Basic Auth credentials are never sent to the API.
3. Render validates `Origin` against `CLIENT_URL` (which is set to `https://<your-pages-domain>`) and returns `Set-Cookie` headers with `HttpOnly; Secure; SameSite=Lax; Path=/` (no `COOKIE_DOMAIN`).
4. Because the browser talks only to `<your-pages-domain>`, auth and CSRF cookies remain **first-party (`SameSite=Lax`)**—avoiding third-party cookie blocking in Safari, Firefox, and Incognito without weakening CORS, CSRF, cookies, or Helmet.

---

## Step 1: Create Two Free MongoDB Atlas M0 Projects

Repeat these steps **twice**—once for a project named `rpp-aquatics-develop` (database `rpp_aquatics_develop`) and once for a project named `rpp-aquatics-prod` (database `rpp_aquatics_prod`):

1. Sign in to MongoDB Atlas and create a **New Project** (`rpp-aquatics-develop`, then `rpp-aquatics-prod`).
2. Inside the project, click **Create Cluster** → choose **M0 Free** → pick the region closest to your Render region (e.g., Mumbai `ap-south-1` or Singapore `ap-southeast-1`).
3. Under **Database Access**, create a dedicated database user with a **strong random 24+ character password** (different for `develop` and `production`). Grant **Read and write to any database** (or restrict specifically to `rpp_aquatics_develop` / `rpp_aquatics_prod` — never Atlas Admin).
4. Under **Network Access**, add IP address `0.0.0.0/0` (Allow Access from Anywhere).
   - **Why `0.0.0.0/0` is required on free tier**: Render Free Web Services do not provide static outbound IP addresses, so IP allowlisting breaks whenever Render rotates egress IPs.
   - **Risk & mitigations**: `0.0.0.0/0` exposes the MongoDB network port to connection attempts from any IP on the internet. Mitigate this by: (a) using a unique, high-entropy 24+ character password per environment, (b) using `mongodb+srv://` (TLS encrypted in transit), (c) giving the DB user only `readWrite` permission on its single database, (d) isolating `develop` and `production` in separate Atlas projects, and (e) never committing `MONGODB_URI` to Git.
5. Click **Connect → Drivers** and copy the `mongodb+srv://...` URI, inserting the database name before `?`:
   - Develop: `mongodb+srv://<dev_user>:<dev_pass>@<dev-cluster>.mongodb.net/rpp_aquatics_develop?retryWrites=true&w=majority`
   - Production: `mongodb+srv://<prod_user>:<prod_pass>@<prod-cluster>.mongodb.net/rpp_aquatics_prod?retryWrites=true&w=majority`

---

## Step 2: Create Two Render Free Web Services (Backend API)

Generate two **separate** strong random JWT secrets locally (never reuse the same secret across environments):

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Create two **Web Services** on Render connected to your GitHub repo (`Ravi-pravin/rppAquatics`):

| Setting | Develop API Service | Production API Service |
|---|---|---|
| **Name** | `rpp-aquatics-api-develop` | `rpp-aquatics-api-prod` |
| **Branch** | `develop` | `main` |
| **Root Directory** | `server` | `server` |
| **Runtime** | Node | Node |
| **Build Command** | `npm install` | `npm install` |
| **Start Command** | `npm start` | `npm start` |
| **Instance Type** | Free | Free |
| **Health Check Path** | `/api/v1/health` | `/api/v1/health` |

### Render Environment Variables

| Variable | Develop Value | Production Value |
|---|---|---|
| `APP_ENV` | `develop` | `production` |
| `NODE_ENV` | `production` | `production` |
| `PORT` | `10000` *(or Render default)* | `10000` *(or Render default)* |
| `CLIENT_URL` | `https://<develop-pages>.pages.dev` | `https://<prod-pages-or-custom-domain>` |
| `CORS_ALLOW_LOCALHOST` | `false` | `false` *(enforced)* |
| `MONGODB_URI` | *(Develop Atlas URI)* | *(Production Atlas URI)* |
| `JWT_SECRET` | *(Unique 48-byte random secret #1)* | *(Unique 48-byte random secret #2)* |
| `JWT_EXPIRES_IN` | `1d` | `1d` |
| `JWT_ISSUER` | `rpp-aquatics` | `rpp-aquatics` |
| `JWT_AUDIENCE` | `rpp-aquatics-client` | `rpp-aquatics-client` |
| `COOKIE_SAME_SITE` | `lax` | `lax` |
| `COOKIE_SECURE` | `true` | `true` *(enforced)* |
| `RATE_LIMIT_WINDOW_MS` | `900000` | `900000` |
| `RATE_LIMIT_MAX` | `100` | `100` |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | `900000` |
| `AUTH_RATE_LIMIT_MAX` | `20` | `20` |
| `PROXY_SHARED_SECRET` | *(Unique 32+ char random secret — same value on Cloudflare Pages `develop`)* | *(Optional — leave unset or set matching secret on prod proxy)* |

*Note*: Leave `COOKIE_DOMAIN` unset so cookies bind strictly to the Cloudflare Pages origin. The server refuses to boot in `production` if `JWT_SECRET` is weak/example, `CLIENT_URL` is localhost or HTTP, `CORS_ALLOW_LOCALHOST=true`, `COOKIE_SECURE=false`, or `MONGODB_URI` is localhost.

---

## Step 3: Create Two Cloudflare Pages Projects (Frontend + Proxy + Develop Gate)

Create **two separate Cloudflare Pages projects** connected to your GitHub repo (`Ravi-pravin/rppAquatics`):

| Setting | Develop Pages Project | Production Pages Project |
|---|---|---|
| **Project Name** | `rpp-aquatics-develop` | `rpp-aquatics-prod` |
| **Production Branch (for this project)** | `develop` | `main` |
| **Root Directory** | `client` | `client` |
| **Build Command** | `npm run build` | `npm run build` |
| **Build Output Directory** | `dist` | `dist` |

*(Disable preview deployments on the production project or configure them separately so only `main` deploys to production.)*

### Cloudflare Pages Environment Variables

Set these in **Project → Settings → Environment variables** (encrypt secrets like Basic Auth password):

| Variable | Scope | Develop Pages Project | Production Pages Project |
|---|---|---|---|
| `VITE_API_BASE_URL` | Build-time | `/` | `/` |
| `VITE_IMAGE_BASE_URL` | Build-time | `https://ik.imagekit.io/<id>` *(or empty until migrated)* | `https://ik.imagekit.io/<id>` *(or empty until migrated)* |
| `APP_ENV` | Runtime (Functions) | `develop` | `production` |
| `API_ORIGIN` | Runtime (Functions) | `https://rpp-aquatics-api-develop.onrender.com` | `https://rpp-aquatics-api-prod.onrender.com` |
| `DEVELOP_BASIC_AUTH_USER` | Runtime (Secret) | *(chosen reviewer username)* | **Do NOT set** |
| `DEVELOP_BASIC_AUTH_PASS` | Runtime (Secret) | *(strong random password)* | **Do NOT set** |
| `PROXY_SHARED_SECRET` | Runtime (Secret) | *(Same 32+ char random secret as Render `develop`)* | *(Optional)* |

### Closing the Direct-Render-URL Gap on `develop`
- On `develop`, set the **same** random `PROXY_SHARED_SECRET` on both Render (`rpp-aquatics-api-develop`) and Cloudflare Pages (`rpp-aquatics-develop`).
- Cloudflare's `/api/*` proxy strips any caller-supplied `X-Proxy-Secret` and injects the secret header only after Basic Auth passes.
- Render rejects any direct API request missing the matching `X-Proxy-Secret` with `403 Forbidden` (leaving only `GET /api/v1/health` and `GET /robots.txt` accessible for Render health checks and crawlers).
- Leave `PROXY_SHARED_SECRET` unset in local development so local requests work directly.

### Why `develop` and `production` Cannot Be Mixed Up Accidentally
- If `APP_ENV` is missing or invalid on Cloudflare Pages, `client/functions/_middleware.js` **fails closed (`503`)** with `X-Robots-Tag: noindex, nofollow`.
- When `APP_ENV=develop`:
  - `/robots.txt` serves `User-agent: *` / `Disallow: /`.
  - Every response includes `X-Robots-Tag: noindex, nofollow`.
  - Every non-`robots.txt` request requires HTTP Basic Auth (`DEVELOP_BASIC_AUTH_USER` / `DEVELOP_BASIC_AUTH_PASS`); if credentials are missing, it fails closed with `503`.
- When `APP_ENV=production`:
  - Basic Auth is **never** prompted (even if `DEVELOP_BASIC_AUTH_*` vars were accidentally present).
  - `X-Robots-Tag: noindex, nofollow` is **never** sent.
  - `/robots.txt` allows public indexing (`Allow: /`, `Disallow: /admin`).

After creating the Pages projects, copy each project's final `https://...` origin back into the matching Render service's `CLIENT_URL` variable and redeploy Render if needed.

---

## Step 4: Create the First Admin Account in Each Environment

Admins cannot self-register through `/register`. Use `server/scripts/createAdmin.js` once per environment without saving admin credentials to any file:

### Local
From `server/` (with your local `server/.env` configured):

```powershell
$env:ADMIN_NAME="Store Admin"
$env:ADMIN_EMAIL="admin@local.test"
$env:ADMIN_PASSWORD="UseAStrongPasswordHere!"
npm run create-admin
Remove-Item Env:ADMIN_NAME, Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

### Develop & Production
Run `create-admin` once from your local machine against the target environment's Atlas URI (or in a one-off shell if available), passing variables only for that single shell command and clearing them immediately afterward:

```powershell
cd server
$env:APP_ENV="develop"              # or "production"
$env:NODE_ENV="production"
$env:CLIENT_URL="https://<target-pages-origin>"
$env:COOKIE_SECURE="true"
$env:MONGODB_URI="<target-atlas-uri>"
$env:JWT_SECRET="<target-jwt-secret>"
$env:ADMIN_NAME="RPP Admin"
$env:ADMIN_EMAIL="admin@yourdomain.com"
$env:ADMIN_PASSWORD="<strong-unique-admin-password>"
npm run create-admin
Remove-Item Env:APP_ENV, Env:NODE_ENV, Env:CLIENT_URL, Env:COOKIE_SECURE, Env:MONGODB_URI, Env:JWT_SECRET, Env:ADMIN_NAME, Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

The script is idempotent: if an account with `ADMIN_EMAIL` already exists, it leaves its role and password unchanged.

---

## Step 5: Exact Git Promotion Steps (`feature/*` → `develop` → `main`)

### 1. Develop on a feature branch from `develop`
```powershell
git checkout develop
git pull origin develop
git checkout -b feature/<short-name>
# make changes, run all tests/lint/build locally, commit
```

### 2. Merge into `develop` and verify in the closed staging environment
```powershell
git checkout develop
git merge --no-ff feature/<short-name>
git push origin develop
```
- Wait for Render (`rpp-aquatics-api-develop`) and Cloudflare Pages (`rpp-aquatics-develop`) to deploy.
- Visit the `develop` URL, enter your Basic Auth username/password, and manually verify:
  - Guest browsing, registration, login, cart, order placement (stock decreases + cart clears), order history.
  - Customer gets denied on `/admin` and `/api/v1/admin/*`.
  - Admin login, product CRUD, stock purchase (stock increases), dashboard summary, order status update & cancel (stock restores).
  - Verify `curl -I https://<develop-pages>/robots.txt` shows `X-Robots-Tag: noindex, nofollow` and `Disallow: /`.

### 3. Pre-Promotion Checklist (required before promoting to `main`)
- [ ] All automated checks pass on `develop`:
  - `npm --prefix server test`
  - `npm --prefix client test`
  - `npm --prefix client run test:ui`
  - `npm --prefix client run lint`
  - `npm --prefix client run build`
  - `git diff --check`
- [ ] `develop` deployment has been manually verified end-to-end by you.
- [ ] No secrets, `.env` files, API keys, or real connection strings appear in `git ls-files` or `git diff main..develop`.
- [ ] Production environment variables are set and verified on both Render (`rpp-aquatics-api-prod`) and Cloudflare Pages (`rpp-aquatics-prod`), with `APP_ENV=production` and distinct `MONGODB_URI` / `JWT_SECRET`.

### 4. Promote `develop` → `main` (Production)
```powershell
git checkout main
git pull origin main
git merge --no-ff develop
git push origin main
```
- Wait for Render (`rpp-aquatics-api-prod`) and Cloudflare Pages (`rpp-aquatics-prod`) to finish deploying.
- Smoke-test production: verify homepage & products load **without** Basic Auth prompt, `X-Robots-Tag` is absent, login works, and `/api/v1/health/ready` returns `200`.

---

## Step 6: Rollback Procedure

If a production release has an issue, roll back immediately without rewriting Git history:

1. **Instant frontend rollback (Cloudflare Pages)**:
   - Open Cloudflare Pages → `rpp-aquatics-prod` → **Deployments** → click `...` on the last known good deployment → **Rollback to this deployment** (takes seconds).
2. **Instant backend rollback (Render)**:
   - Open Render → `rpp-aquatics-api-prod` → **Events / Deploys** → select the last known good commit → **Redeploy** (or revert via Git below).
3. **Clean Git rollback on `main`**:
   ```powershell
   git checkout main
   git pull origin main
   git revert -m 1 HEAD
   git push origin main
   ```
   *(Never use `git push --force` on `main` or `develop`. Because `StockPurchase` is append-only and legacy order statuses are safely mapped at runtime, rolling back application code does not delete or corrupt database records.)*
