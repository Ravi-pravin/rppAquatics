# RPP Aquatics — Deployment Guide (Local → Production)

This project uses a simple **two-environment**, **100% free-tier** workflow:

| Environment | Git Branch | Frontend Host | Backend Host | Database |
|---|---|---|---|---|
| **Local** | `feature/*` | Vite (`http://localhost:5173`) | Node (`http://localhost:5000`) | Local MongoDB (`rs0` replica set) |
| **Production** | `main` | Cloudflare Pages (Free) | Render Web Service (Free) | MongoDB Atlas M0 (Free) |

Never commit real `.env` files or secrets to git. Only `.env.example` files are tracked.

---

## Free-Tier Limits & Operational Notes

| Service | Free Tier Limits | Practical Notes |
|---|---|---|
| **Cloudflare Pages** | Unlimited static bandwidth, 500 builds/month, 100,000 Functions requests/day | Runs `client/functions/api/[[path]].js` so `/api/*` stays same-origin and `SameSite=Lax` cookies work cleanly. |
| **Render Free Web Service** | 750 free instance hours/month, 512 MB RAM, sleeps after 15 min idle | First request after sleep takes ~30–50 s (cold start). Subsequent requests are fast. |
| **MongoDB Atlas M0** | 512 MB storage, shared RAM, replica set included (supports transactions) | Required for atomic order/stock and stock-purchase transactions. |
| **ImageKit Free** | 20 GB/month bandwidth, 20 GB storage | Product, category, and site images resolve via `VITE_IMAGE_BASE_URL`. |

---

## Step 1: Production Database (MongoDB Atlas M0 Free)

1. Create a free **M0** cluster in MongoDB Atlas (e.g. project `rpp-aquatics-prod`, database `rpp_aquatics_prod`).
2. Under **Database Access**, create a database user with **readWrite** access to `rpp_aquatics_prod` and a strong random password.
3. Under **Network Access**, add `0.0.0.0/0` (Render Free services do not have fixed outbound IP addresses).
   - **Risk & mitigation:** `0.0.0.0/0` allows connections from any IP to reach the Atlas login prompt, so always use a unique 24+ character random database password, least-privilege `readWrite` role only, and never commit `MONGODB_URI`.
4. Copy the `mongodb+srv://...` connection string for Render.

---

## Step 2: Production Backend API (Render Free Web Service)

Create **one** Render **Web Service** (not a Static Site) connected to your GitHub repo:

| Setting | Value |
|---|---|
| **Branch** | `main` |
| **Root Directory** | `server` |
| **Build Command** | `npm install` |
| **Start Command** | `npm start` |
| **Health Check Path** | `/api/v1/health` |
| **Instance Type** | Free |

### Render Environment Variables

Generate a fresh random `JWT_SECRET` locally (never commit or share it):

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Set these in **Render → Environment**:

| Variable | Value |
|---|---|
| `APP_ENV` | `production` |
| `NODE_ENV` | `production` |
| `PORT` | `5000` *(or Render default)* |
| `CLIENT_URL` | `https://<your-pages-project>.pages.dev` *(no trailing slash)* |
| `CORS_ALLOW_LOCALHOST` | `false` |
| `MONGODB_URI` | *(Atlas production `mongodb+srv://...` URI)* |
| `JWT_SECRET` | *(generated 48-byte random secret)* |
| `JWT_EXPIRES_IN` | `1d` |
| `JWT_ISSUER` | `rpp-aquatics` |
| `JWT_AUDIENCE` | `rpp-aquatics-client` |
| `COOKIE_SAME_SITE` | `lax` |
| `COOKIE_SECURE` | `true` |
| `RATE_LIMIT_WINDOW_MS` | `900000` |
| `RATE_LIMIT_MAX` | `100` |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` |
| `AUTH_RATE_LIMIT_MAX` | `20` |

> **Startup safety guard:** When `APP_ENV=production`, the server refuses to start if `JWT_SECRET` is weak/example, `CLIENT_URL` is `localhost` or `http://`, `MONGODB_URI` is `localhost`, `COOKIE_SECURE=false`, or `CORS_ALLOW_LOCALHOST=true`.

---

## Step 3: Production Frontend (Cloudflare Pages Free)

Create **one** Cloudflare Pages project connected to your GitHub repo:

| Setting | Value |
|---|---|
| **Production Branch** | `main` |
| **Root Directory** | `client` |
| **Build Command** | `npm run build` |
| **Build Output Directory** | `dist` |

### Cloudflare Pages Environment Variables

Set these **3 variables** in **Project → Settings → Environment variables**:

| Variable | Scope | Value |
|---|---|---|
| `VITE_API_BASE_URL` | Build-time | `/` |
| `VITE_IMAGE_BASE_URL` | Build-time | `https://ik.imagekit.io/<your_imagekit_id>` |
| `API_ORIGIN` | Runtime (Functions) | `https://<your-render-api>.onrender.com` *(no trailing slash)* |

### How First-Party Cookies & CSRF Work Through the Proxy
- The React app sends API requests to `/api/v1/...` on the Cloudflare Pages origin (`VITE_API_BASE_URL=/`).
- `client/functions/api/[[path]].js` proxies `/api/*` to `API_ORIGIN` while forwarding `Origin`, `Referer`, `Cookie`, `X-CSRF-Token`, `X-Requested-With`, and `Set-Cookie`.
- Because the browser talks only to the Cloudflare Pages origin, auth cookies (`HttpOnly; Secure; SameSite=Lax`) and CSRF cookies stay first-party without weakening CORS, CSRF, or Helmet settings.
- After Cloudflare creates your `https://<project>.pages.dev` URL, copy it into Render's `CLIENT_URL` variable and redeploy Render if needed.

---

## Step 4: Create the First Production Admin Account

Admins cannot register through `/register`. Run `create-admin` once against your production Atlas URI (passing variables only for that single command, then clearing them immediately):

```powershell
cd server
$env:APP_ENV="production"
$env:NODE_ENV="production"
$env:CLIENT_URL="https://<your-pages-project>.pages.dev"
$env:COOKIE_SECURE="true"
$env:MONGODB_URI="<production-atlas-uri>"
$env:JWT_SECRET="<production-jwt-secret>"
$env:ADMIN_NAME="RPP Admin"
$env:ADMIN_EMAIL="admin@yourdomain.com"
$env:ADMIN_PASSWORD="<strong-unique-admin-password>"
npm run create-admin
Remove-Item Env:APP_ENV, Env:NODE_ENV, Env:CLIENT_URL, Env:COOKIE_SECURE, Env:MONGODB_URI, Env:JWT_SECRET, Env:ADMIN_NAME, Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

The script is idempotent: if an account with `ADMIN_EMAIL` already exists, it leaves it unchanged.

---

## Step 5: Everyday Workflow (`feature/*` → Local Test → `main`)

1. Create a feature branch from `main`:
   ```powershell
   git checkout main
   git pull origin main
   git checkout -b feature/<short-name>
   ```
2. Develop and test locally using `ENV_FILE=.env.local-dev` (local MongoDB `rs0` replica set):
   ```powershell
   npm --prefix server test
   npm --prefix client test
   npm --prefix client run test:ui
   npm --prefix client run lint
   npm --prefix client run build
   git diff --check
   ```
3. Verify the **pre-deploy checklist**:
   - [ ] All server tests, client unit tests, client UI tests, lint, and build pass.
   - [ ] Manually verified locally against `rpp_aquatics_dev`.
   - [ ] No secrets or `.env` files in `git status` or `git diff`.
   - [ ] Any new production environment variables are set on Render / Cloudflare Pages.
4. Merge into `main` and push:
   ```powershell
   git checkout main
   git merge --no-ff feature/<short-name>
   git push origin main
   ```
5. Confirm Render and Cloudflare Pages finish deploying cleanly, then smoke-test the live site.

---

## Rollback

- **Instant host rollback:** In Render (**Events → Rollback to this deploy**) and Cloudflare Pages (**Deployments → Rollback to this deployment**), revert to the previous healthy release immediately.
- **Git rollback (never force-push `main`):**
  ```powershell
  git checkout main
  git revert -m 1 <bad-merge-commit-sha>
  git push origin main
  ```
