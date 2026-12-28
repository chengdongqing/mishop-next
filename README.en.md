<div align="center">

<img src="public/logo.png" alt="Xiaomi logo" width="64" height="64" />

# 小米商城 · Xiaomi Storefront

An independent open-source storefront learning project with an integrated POD design editor and operations dashboard. Not an official Xiaomi store.

**Next.js 16 · React 19 · Ant Design 6 · TypeScript 6 · Vite+**

[简体中文](./README.md) · [Quick start](#-quick-start) · [Features](#-features) · [Developer docs](#-developer-docs)

<img src="readme/home.png" alt="Storefront home" width="430" /> <img src="readme/buy.png" alt="Product purchase page" width="430" />

</div>

## ✨ Features

### Commerce and operations

- Storefront, categories, SPU/SKU variants, inventory, flash sales, product launches, cart, checkout, orders, after-sales, reviews, favorites and videos.
- Visual merchandising of navigation, shortcuts, home-page categories and product floors; editable drafts, save/cancel, inline renaming and hierarchical drag-and-drop product image sorting.
- Operational charts, sales/order trends and user behavior analytics with real-time updates; administrators, granular role permissions, audit records, masked diagnostics, request latency and error tracking.

### Native POD design editor

- Integrated SVG/Canvas design workspace: editable text, fonts, photos, clipart, templates, layer ordering, conditional visibility, grouping, rotation, scaling, positioning and crop controls.
- WebGL/glfx perspective warping and composited mockups, live personalization forms, buyer image upload/crop, Sharp and browser-based rendering with PNG/WebP output.
- Private media and resource management, portable ZIP import/export, product-link import, integrity validation and deduplication; designs and physical print regions can be associated with individual SKUs.
- Server-validated selections, customization fees and immutable order snapshots; authorized original-image downloads and manual high-resolution flat PNG generation for eligible orders, not automatic fulfillment.

### Full-stack highlights

- Next.js App Router, React Server Components, Server Actions, SSR/SSG/ISR, event-driven revalidation and independent real-time validation of price, inventory and account data.
- React 19 Activity with intercepted routes preserves lists, filters, pagination and scroll positions on detail navigation; React Compiler and localized Suspense skeletons reduce unnecessary rendering and flashing.
- Redis Search: Pinyin, synonyms, simplified/traditional Chinese, prefix/fuzzy matching, typo correction, relevance, category/tag/stock facets, price/sales/rating sorting and bounded pagination; explicit degraded mode with authoritative MySQL data.
- Liquid Glass-inspired navigational surfaces, light/dark themes, solid overlays, responsive layouts, accessible keyboard controls, compact pill controls and Motion animations.
- Simplified and traditional Chinese, English and Arabic with RTL; React Markdown document editing, preview, publishing and audit for agreements, privacy policies and help content.
- Auth.js email/password and verification-code flow, account linking and devices, GitHub/Google OAuth, SMTP mail; WeChat/Alipay authorization requires eligible credentials. Socket.IO with Redis Pub/Sub, BullMQ order expiry and background jobs.
- WeChat Native and Alipay web payment adapters, signed callbacks, amount checks, idempotent ledger and refunds; isolated local simulation is not a real payment. Shared `/api/v1` REST API for mobile clients.

## 🧱 Technology stack

| Layer                            | Technologies                                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| Application                      | Next.js 16, React 19, TypeScript 6, React Compiler, Server Actions                                  |
| Interface                        | Ant Design 6, Tailwind CSS 4, Liquid Glass-inspired UI, Motion 12, dnd-kit, Heroicons, ahooks, clsx |
| Design and imaging               | SVG, Canvas, WebGL/glfx, Zustand 5, Sharp, Playwright, fflate ZIP, optional Google Fonts and Mapbox |
| Data and search                  | MySQL 8.4+, Drizzle ORM, Redis 8, Redis Search, ioredis, pinyin-pro, OpenCC, Zod 4, Decimal.js      |
| Internationalization and content | React Markdown, next-intl, RTL, Day.js, SVG charts                                                  |
| Authentication and mail          | Auth.js 5 (beta), OAuth 2.0, bcryptjs, Nodemailer 11, SMTP                                          |
| Real-time and jobs               | Socket.IO 4, Redis Pub/Sub, BullMQ 5                                                                |
| Toolchain and testing            | Node.js 24, pnpm 11, Vite+ 1 (Oxc / Vitest), Playwright, single database baseline                   |

Explore [rendering](./docs/storefront-rendering.md), [search](./docs/storefront-product-search.md), [customization](./docs/native-customization.md), [mobile API](./docs/mobile-api.md) and [diagnostics](./docs/diagnostics.md).

## 🚀 Quick start

This workflow is for a **new, empty local development database** on a fresh computer. There is no separate POD or UI project to install. A locally provisioned email/password account and the dashboard work without third-party keys.

### 1. Install tools and dependencies

Install Node.js 24 and Vite+. See the [official Vite+ guide](https://viteplus.dev/guide/) for VP installation.

Clone your repository and enter the project root:

```bash
vp install
# or: pnpm install --frozen-lockfile
```

### 2. Start MySQL and Redis

You can skip Docker if you already have local MySQL 8.4+ and Redis 8 with `FT.CREATE` / `FT.SEARCH`. This optional Docker setup uses persistent development volumes. Choose different container names and ports if occupied; never replace an existing instance.

```bash
docker run --name mysql \
-e MYSQL_ROOT_PASSWORD=yourpassword \
-p 3306:3306 \
-e MYSQL_DATABASE=mishop \
-d mysql:8.4
docker run --name redis -p 6379:6379 -d redis:8
```

For a manual MySQL installation, start the service. The initializer can create the configured local database (default `mishop`) if the connection user has CREATE DATABASE permission; you may also create an empty database first. Use a dedicated least-privilege database user in production.

### 3. Configure `.env.local`

```bash
cp .env.local.example .env.local
# Generate AUTH_SECRET, then paste the output into .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Windows PowerShell users can run `Copy-Item .env.local.example .env.local`. Set the following variables; the optional settings may remain at their defaults. URL-encode special characters in your database password when using a connection URL.

```dotenv
DATABASE_URL=mysql://root:yourpassword@localhost:3306/mishop
REDIS_URL=redis://localhost:6379
AUTH_SECRET=REPLACE_WITH_YOUR_RANDOM_SECRET
AUTH_URL=http://localhost:3000
MISHOP_SEED_ADMIN_EMAIL=YOUR_LOCAL_ADMIN_EMAIL
MISHOP_SEED_ADMIN_PASSWORD=YOUR_UNIQUE_12_TO_20_CHARACTER_ALPHANUMERIC_PASSWORD
MISHOP_SEED_DEMO_DATA=false
PAYMENT_TIMEOUT=30
```

**Never commit `.env.local`, real credentials, backups or uploaded assets.**

### 4. Initialize the database and administrator once

```bash
vp run db:init
# or, after dependencies are installed: pnpm run db:init
```

Wait until MySQL is ready. The initializer applies the single complete baseline `migrations/000-base-schema.sql`. It prepares products and SKUs, menus and content, administrator roles, legal documents, customization design/media/print schema, orders, payment ledger, OAuth, flash sales, product launches and reviews. Redis indexes, caches and queues are created on demand by the normal services; there is no need to copy or clear Redis data.

By default only the baseline catalog, homepage content, system settings and administrator are initialized; no synthetic orders or designs. Explicitly set `MISHOP_SEED_DEMO_DATA=true` before first initialization to opt into the following test records.

| Feature                         | Ready-to-use examples                                                                                                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cart, favorites and checkout    | Sign into the storefront as the initialized administrator; an ordinary product, favorite and fictitious shipping address are ready (do not ship)                                                                                                          |
| Orders, after-sales and reviews | Six historical `DEMO-` orders, plus one unpaid example when all real payment channels are disabled (expires under the normal payment timeout)                                                                                                             |
| Flash sale and product launch   | `demo-flash-sale` (active for approximately seven days), `demo-product-launch` (launches approximately seven days later); edit them in the dashboard                                                                                                      |
| Personalization                 | `demo-personalized-mug`, with an associated name design, SKU, print region and real local PNG mockup draft; initially disabled, unpublished and out of stock. Use the regular dashboard workflow to configure, enable and publish it before buyer testing |

Synthetic paid orders use separate `SIMULATED-DEMO-` references, without real provider transaction IDs, verified receipts, notifications or print jobs. Initialization sends no email, accesses no OAuth provider, makes no payment calls and downloads no external assets. Continuing simulated payments or fulfillment still requires the existing local simulation and permission gates. Cancel any synthetic unpaid order before enabling real payment. These samples are for development, never a live trading database.

- A successful run prints `initialized`; a repeat prints `already_initialized` and preserves all data. It does not renew expired flash sales, recreate deleted samples or change the demo setting.
- Existing, old, partially initialized or version-mismatched databases are rejected. No tables are automatically deleted or overwritten and unknown migrations are not replayed. MySQL DDL is not atomic; preserve a failed database for diagnosis, then use a new empty development database.
- This initial admin is for local development only. Its email is explicitly provisioned by the operator, not independently verified by an external mail provider. Remove `MISHOP_SEED_ADMIN_PASSWORD` from `.env.local` after initialization and keep the password securely yourself.
- The legacy GET `/seed` no longer writes data. Prefer the CLI. If you need HTTP initialization, set a random `MISHOP_SEED_TOKEN` of at least 32 characters in development only, start the Web service and call `POST /seed` with `Authorization: Bearer <token>`. It is disabled without the token. Never store the token in URLs, logs or Git.

### 5. Start the services

```bash
vp run dev:all
# Web only: vp run dev
```

| Address                       | Purpose                                                               |
| ----------------------------- | --------------------------------------------------------------------- |
| `http://localhost:3000`       | Storefront                                                            |
| `http://localhost:3000/admin` | Operations dashboard; sign in using the configured email and password |

`dev:all` starts Next.js, the BullMQ worker and Socket.IO for expiry processing and status notifications. Stop with `Ctrl+C`. All services must share the same database and Redis; restart them after changing environment variables.

## 🔐 Optional integrations

See [`.env.local.example`](./.env.local.example) for the complete configuration. Real payment and mail providers are not contacted by default; the base local environment is enough to start the application.

| Service                  | Main settings                                                                                                         | Requirements                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| SMTP                     | `SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM`                                                                            | Authorized sender; port 465 for TLS, port 587 for STARTTLS. Email verification fails explicitly when not configured           |
| GitHub OAuth             | `AUTH_GITHUB_ID/SECRET`                                                                                               | OAuth App callback `/api/auth/callback/github`                                                                                |
| Google OAuth             | `AUTH_GOOGLE_ID/SECRET`                                                                                               | Web Client callback `/api/auth/callback/google`                                                                               |
| WeChat sign-in           | `AUTH_WECHAT_ID/SECRET/ORIGIN`                                                                                        | Approved website application, HTTPS authorization origin, callback `/api/auth/callback/wechat`                                |
| Alipay sign-in           | `AUTH_ALIPAY_ID/PRIVATE_KEY/PUBLIC_KEY/ORIGIN`                                                                        | Approved website authorization, HTTPS, callback `/api/auth/callback/alipay`                                                   |
| Fonts and maps           | `GOOGLE_FONTS_API_KEY`, `MAPBOX_ACCESS_TOKEN`                                                                         | Server-side Google Fonts key; only a public `pk.` Mapbox token                                                                |
| Local payment simulation | `MISHOP_PAYMENT_SIMULATION_ENABLED=true`                                                                              | Local `next dev` or `next start`, exact loopback origin and `/mishop` DB; all live payment flags off                          |
| Real payments            | `MISHOP_PAYMENT_ENABLED`, `MISHOP_PAYMENT_SCHEMA_READY`, provider flags, public HTTPS origin and merchant credentials | Disabled by default; enable only after separate review, qualifying merchant credentials and controlled integration acceptance |

GitHub and Google generally accept `http://localhost:3000` as a local callback prefix; production must use the actual HTTPS origin. WeChat/Alipay website login and payment require separate qualifications and credentials. OAuth does not auto-merge email identities or grant administrators privileges. See [authentication configuration](./docs/email-auth.md) and [payment configuration and callbacks](./docs/payments.md).

For local personalization checkout and simulated payments, enable `MISHOP_NATIVE_CHECKOUT_LOCAL=1` and `MISHOP_PAYMENT_SIMULATION_ENABLED=true`, keeping all actual payment channels off. The mode accepts `dev` and `start` only for a loopback database and same-origin local requests; simulated ledger records are never genuine payments. For deployed customization, enable `MISHOP_NATIVE_CHECKOUT_ENABLED=true` and configure the storefront HTTPS `AUTH_URL`; payment and manual print rendering remain independently configured. See [customization and print boundaries](./docs/native-production-parity.md).

## 🛠️ Development and verification

```bash
vp fmt               # formatting
vp check             # formatting, lint and type checking
vp test              # regression tests
vp run build         # production build
vp run start:all     # start built Web, queue and Socket.IO services
```

VP checks staged files before Git commits; do not bypass the hook. Database/Redis integration tests use independent disposable services and `TEST_DATABASE_URL`, `TEST_REDIS_URL`, never an existing business database. See [architecture](./ARCHITECTURE.md) for tested behaviors and boundaries.

## 📦 Upgrades and production boundaries

- **Do not initialize an existing database.** Back up the database and uploaded resources, stop Web/worker services, compare applied versions and actual schema, then review and apply missing [historical migrations](./ARCHITECTURE.md#数据库基线) individually. `000-base-schema.sql` is only a fresh-install baseline, not an incremental upgrade.
- The application updates the Redis Search index from authoritative data. Redis without the Search module only provides limited fallback matching, not full search.
- Real mail, third-party authorization, and merchant payment credentials require operator configuration and acceptance. Local simulations do not represent real monetary transactions or production fulfillment. See [customization acceptance](./docs/native-production-parity.md) for advanced capabilities and launch boundaries.

## 📚 Developer docs

| Document                                                                                           | Contents                                                  |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [Architecture](./ARCHITECTURE.md) / [Storefront map](./docs/storefront-map.md)                     | Project structure, data and business boundaries           |
| [Native customization](./docs/native-customization.md) / [RPC](./docs/native-customization-rpc.md) | Integrated POD module and internal interfaces             |
| [Customization migration](./docs/native-customization-migration.md)                                | Legacy designs and assets                                 |
| [Authentication](./docs/email-auth.md) / [Payments](./docs/payments.md)                            | SMTP, OAuth, signatures, callbacks and simulated payments |
| [Product search](./docs/storefront-product-search.md)                                              | Redis Search, indexing and performance                    |

## 🖼️ Screenshots

<img src="readme/search.png" alt="Search" width="190" /> <img src="readme/cart.png" alt="Cart" width="190" /> <img src="readme/orders.png" alt="Orders" width="190" /> <img src="readme/auth.png" alt="Authentication" width="190" />

> Historical screenshots are visual references. The running application is the source of truth for current functionality and appearance.

## 📄 License and disclaimer

The project code is provided under the [MIT License](./LICENSE). This is an independent learning and open-source demonstration, not an official Xiaomi product. Third-party brand marks, images, fonts and assets remain the property of their respective owners; the code license does not grant rights to redistribute those assets. Review asset permissions before public release.
