# API Map — quick reference

**Base URL:** `http://localhost:5000/api` (set `PORT` to override)

**Auth:** login/register set an httpOnly cookie `admin_token`. Send it with every protected request (browser does this automatically; REST Client keeps it per host).

**Response shape**
- OK → `{ "success": true, "data": ... }`
- Error → `{ "success": false, "message": "...", "errors": { field: message } }`

**Auth levels:** `public` · `cookie` · `cookie + super` (super_admin role required)

---

## Auth — `backend/src/routes/adminAuth.routes.ts`

| Method | Path | Auth | What it does |
|---|---|---|---|
| POST | `/auth/login` | public | Login; body `{ email, password }` |
| POST | `/auth/register/mobile/request-code` | public | Check `{ email, mobile }` uniqueness, then create a 10-minute mobile verification code. Duplicate details return `409` before OTP; development returns `developmentCode`; production returns `503` until SMS delivery is configured. |
| POST | `/auth/register/mobile/verify-code` | public | Verify code; body `{ mobile, code }`; returns a short-lived, single-use `verificationToken`. |
| POST | `/auth/register` | public | Self-register shop + owner after mobile verification; body `{ shopName, name, email, mobile, address?, password, verificationToken }`. Duplicate shop names are allowed; URL slugs receive numeric suffixes. |
| POST | `/auth/logout` | public | Clear cookie |
| GET | `/auth/me` | cookie | Current user + role/shop |
| PUT | `/auth/profile` | cookie | Update own name/email/mobile |
| PUT | `/auth/password` | cookie | Change own password |

**Limits:** login = 5 failed tries / 15 min · register = 3 tries / 5 min · OTP request = 3 / 5 min · OTP verification = 10 / 5 min · 5 incorrect codes per challenge.
Verification codes expire after 10 minutes and are stored as keyed hashes. On `429` the `Retry-After` header is returned; the register page shows a live countdown.

---

## Storefront — public

| Method | Path | Auth | What it does |
|---|---|---|---|
| GET | `/products` | public | Product list |
| GET | `/products/:slug` | public | Product by slug |
| POST | `/orders` | public | Place an order |

Files: `product.routes.ts`, `order.routes.ts`

---

## Shop user — cookie required

| Method | Path | What it does |
|---|---|---|
| GET | `/shop/products` | List products |
| GET | `/shop/products/:id` | Product detail |
| POST | `/shop/products` | Create product |
| PUT | `/shop/products/:id` | Update product |
| DELETE | `/shop/products/:id` | Delete product |
| GET | `/shop/orders` | List orders (`page`, `limit`, `status`, `paymentStatus`, `area`, `dateFrom`, `dateTo`, `q`) |
| GET | `/shop/orders/:id` | Order detail |
| PATCH | `/shop/orders/:id/status` | Update order status |
| GET | `/shop/dashboard` | Dashboard data |
| GET | `/shop/sidebar-stats` | Sidebar badge counts |
| GET / PUT | `/shop/settings/store` | Store settings |
| GET / PUT | `/shop/settings/storefront` | Storefront settings |
| GET / PUT | `/shop/settings/orders` | Order settings |
| GET / PUT | `/shop/settings/courier` | Courier settings |

Files: `adminProduct.routes.ts`, `adminOrder.routes.ts`, `adminDashboard.routes.ts`, `adminSidebarStats.routes.ts`, `adminSettings.routes.ts`

---

## Super admin — `cookie + super`

| Method | Path | What it does |
|---|---|---|
| GET | `/admin/super/dashboard` | Platform dashboard |
| GET | `/admin/super/sidebar-stats` | Sidebar counts |
| GET | `/admin/super/users` | Users (`page`, `limit`, `q`, `roleId`, `shopId`, `status`) |
| POST | `/admin/super/users` | Create user |
| PATCH | `/admin/super/users/:id` | Update user |
| PATCH | `/admin/super/users/:id/password` | Reset user password |
| DELETE | `/admin/super/users/:id` | Delete user |
| GET | `/admin/super/roles` | Roles |
| POST | `/admin/super/roles` | Create role |
| PATCH | `/admin/super/roles/:id` | Update role |
| DELETE | `/admin/super/roles/:id` | Delete role |
| GET | `/admin/super/shops` | Shops |
| POST | `/admin/super/shops` | Create shop; duplicate names receive distinct URL slugs |
| PATCH | `/admin/super/shops/:id` | Update shop / status |
| GET | `/admin/super/audit` | Audit log (`page`, `limit`, `q`, `action`, `userId`, `shopId`, `dateFrom`, `dateTo`) |

File: `adminSuper.routes.ts`

---

## Status codes

`200` ok · `201` created · `400` bad id · `401` no session · `403` wrong role / inactive · `404` not found · `409` duplicate (email, slug) · `422` validation · `429` rate limit · `500` server error

## Manual tests (VS Code REST Client)

- `api-tests/courier-test.http` — super admin flows (login, users, roles, shops, audit)
- `api-tests/shop-registration-test.http` — registration requires a verified mobile; duplicate email → `409`
