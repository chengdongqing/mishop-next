<div align="center">

<img src="public/logo.png" alt="MiShop project logo" width="72" height="72" />

# Mi Shop

**A full-stack storefront combining commerce, product personalization and content operations.**

Next.js 16 · React 19 · TypeScript 6 · Ant Design 6 · Vite+

[简体中文](./README.md) · [Quick start](#quick-start) · [Technical highlights](#technical-highlights) · [Screenshots](#screenshots) · [Developer docs](#developer-docs)

</div>

|                              Storefront home · Light mode                              |                                    Product purchase page · Dark mode                                     |
| :------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/home.png" alt="Storefront home · Light mode" width="440" /> | <img src="docs/screenshots/product-dark-mode.png" alt="Product purchase page · Dark mode" width="440" /> |

> An independent learning and open-source demonstration, not an official Xiaomi store. The source code is MIT-licensed; live merchant payments are disabled by default.

## Technical highlights

| Highlight                           | Implementation                                                                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Event-driven ISR**                | Next.js App Router, RSC, Server Actions and SSR/SSG/ISR. Catalog and content updates invalidate dependent caches; price, availability and identity are independently validated in real time.                                                                |
| **Dynamic product introductions**   | Shared TSX, JSX, HTML and CSS resources with build, preview, list/grid views and custom product tabs; Shadow DOM isolates storefront styles and admin previews use a separate sandbox.                                                                      |
| **React 19 interactions**           | Activity and intercepted routes preserve scroll, pagination and filters; ViewTransition animates shared product images; Suspense skeletons minimize layout flicker, and React Compiler optimizes rendering.                                                 |
| **Integrated personalization**      | SVG/Canvas layer editing, WebGL mockup perspective, conditional forms, live previews, portable design ZIP import/export, SKU print regions and server-validated customization fees.                                                                         |
| **Redis Search**                    | Four-language names and attributes, Pinyin, traditional/simplified Chinese, synonyms, prefixes, fuzzy matches and typo correction. Catalog changes update the index incrementally; MySQL remains authoritative and failures have an explicit degraded mode. |
| **Localization and design**         | Simplified Chinese, Traditional Chinese, English, Arabic and RTL; translated catalog fields fall back to the source text. Liquid Glass-inspired UI, light/dark themes, responsive layouts, Motion animations and keyboard controls.                         |
| **Unified data and initialization** | A single MySQL schema baseline, explicit development and production empty-database setup, optional local demo content. Socket.IO, Redis and BullMQ support authorized refresh and background tasks.                                                         |

## Features

### Consumer storefront

- Categories and search, SKU variants, inventory, flash sales, product launches, favorites, carts, checkout, orders, after-sales/refunds, reviews and videos.
- Product personalization with conditional forms, buyer upload and crop, mockups, customization fees, real SKU availability and immutable order snapshots.
- Email/password and verification codes, account linking, recovery, device sessions and optional GitHub, Google, WeChat and Alipay authentication; multilingual agreements, privacy policies and help center.

### Operations dashboard

- Products, categories, labels, customers, orders, reviews, launches, flash sales, videos and home-page content management; reusable product introductions with editing, building and previews.
- Visual navigation, hero categories, shortcuts and product floors with save/cancel, drag-and-drop ordering, inline editing and grouped product image sorting.
- SKU and individual-product analytics, browsing behavior, user, order and sales trends with time filters and year-over-year comparisons; independently validated current inventory and orders.
- Personalization design and asset management: text, fonts, clipart, groups, transforms, crops, conditional visibility and WebGL mockups, ZIP import/export, authorized private media, integrity checks and deduplication. Eligible orders allow authorized original-image download and PNG/WebP or high-resolution production artwork for manual work, not automatic printing or fulfillment.
- Administrators, roles, granular permissions, operation audits and sensitive diagnostics; sessions, authorization and ownership are enforced server-side.

### Engineering and business safety

- Auth.js device sessions, Redis revocation, authorized Socket.IO invalidation, BullMQ order expiry and shared `/api/v1` REST business rules.
- WeChat Native and Alipay website payment adapters with whole-order refunds, signature and amount checks, idempotent ledger and inventory transactions. Live merchant channels require separate acceptance; simulation does not move real funds.
- Independently maintained translated catalog fields; authors maintain custom dynamic-introduction text in source code, without automatic translation.

## Technology stack

| Layer                    | Technologies                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Application and UI       | Next.js 16, React 19, TypeScript 6, React Compiler, Ant Design 6, Tailwind CSS 4, Motion, Heroicons, dnd-kit, ahooks, clsx |
| Design and imaging       | SVG, Canvas, WebGL, Zustand 5, Sharp, Playwright, fflate, optional Google Fonts and Mapbox                                 |
| Data and search          | MySQL 8.4+, Drizzle ORM, Redis 8, Redis Search, ioredis, pinyin-pro, OpenCC, Zod 4, Decimal.js                             |
| Localization and content | next-intl, React Markdown, RTL, Day.js, SVG analytics charts                                                               |
| Authentication and jobs  | Auth.js 5 (beta), OAuth 2.0, bcryptjs, Nodemailer, SMTP, Socket.IO 4, BullMQ 5                                             |
| Toolchain                | Node.js 24, pnpm 11, Vite+ (Oxc / Vitest), Playwright                                                                      |

## Quick start

This workflow starts with a new, empty local development database. A locally provisioned email/password account and the dashboard work without third-party keys. Step 4 also covers initial production database setup.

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

Wait until MySQL is ready. The initializer applies the single complete baseline `migrations/000-base-schema.sql`. It prepares products and SKUs, menus and content, administrator roles, legal documents, customization design/media/print schema, orders, payment ledger, OAuth, flash sales, product launches and reviews. Redis indexes, caches and queues are created on demand by the normal services; no manual Redis initialization is required.

By default, initialization creates four-language basic categories and tags, internal navigation, essential configuration, the initial administrator, and 12 legal documents (agreements, privacy policies and help content across four languages). It adds no sample products, SKU inventory, advertisements, videos, external links or home-page product floors. Set `MISHOP_SEED_DEMO_DATA=true` explicitly in local development to generate four-language demonstration content, including products, inventory, advertisements, videos, home-page floors, carts, orders, promotions and customization examples. Demo data is disabled by default, prohibited in production mode, and must never be used for real sales, payments or fulfillment.

- Repeating the same completed, structurally complete baseline returns `already_initialized` without overwriting data; unknown nonempty databases, incompatible versions, incomplete initialization or missing required tables/indexes are rejected.
- Supply the initial administrator email and password yourself. Remove `MISHOP_SEED_ADMIN_PASSWORD` from `.env.local` after initialization.

**First production database initialization:** explicitly create an empty MySQL database (production mode does not create it for you). Grant the initialization account the permissions needed to create the baseline schema; configure `DATABASE_URL`, `MISHOP_SEED_ADMIN_EMAIL`, `MISHOP_SEED_ADMIN_PASSWORD` (12–20 letters and digits), and `MISHOP_SEED_DEMO_DATA=false`. Run from the repository root:

```bash
NODE_ENV=production pnpm run db:init --production
```

Both `--production` and `NODE_ENV=production` are required. Never replay the baseline into an existing business database. Remove the initial password environment variable after successful initialization and run the deployed application with a dedicated least-privilege database account. Initialization does not enable real payments or external services.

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

## Optional integrations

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

For local personalization checkout and simulated payments, enable `MISHOP_NATIVE_CHECKOUT_LOCAL=1` and `MISHOP_PAYMENT_SIMULATION_ENABLED=true`, keeping all actual payment channels off. The mode accepts `dev` and `start` only for a loopback database and same-origin local requests; simulated ledger records are never genuine payments. For deployed customization, enable `MISHOP_NATIVE_CHECKOUT_ENABLED=true` and configure the storefront HTTPS `AUTH_URL`; payment and manual print rendering remain independently configured. See [customization and print boundaries](./docs/customization.md#正式商城人工加工).

## Development and verification

```bash
vp fmt               # formatting
vp check             # formatting, lint and type checking
vp test              # regression tests
vp run build         # production build
vp run start:all     # start built Web, queue and Socket.IO services
```

VP checks staged files before Git commits; do not bypass the hook. Database/Redis integration tests use independent disposable services and `TEST_DATABASE_URL`, `TEST_REDIS_URL`, never an existing business database. See [architecture](./docs/architecture.md) for architecture and business boundaries.

## Deployment and security

- Keep the complete locked dependencies for `pnpm run build` and retain the build artifacts. Runtime product-introduction validation and formatting use `typescript`, `tailwindcss` and `vite-plus/fmt`; the deployment must make these tools and `scripts/dist/dynamic-page-editor/assets.json` available. A production-dependencies-only deployment needs separate verification and is not guaranteed to work. The Web, Worker and Socket.IO startup scripts also use the project toolchain.

- **Do not initialize an existing database.** Back up the database and uploaded resources, stop Web/worker services, review the actual database schema and required targeted changes against the [database baseline](./docs/architecture.md#数据库基线). `000-base-schema.sql` is only a fresh-install baseline, not an incremental upgrade.
- The application updates the Redis Search index from authoritative data. Redis without the Search module only provides limited fallback matching, not full search.
- Real mail, third-party authorization, and merchant payment credentials require operator configuration and acceptance. Local simulations do not represent real monetary transactions or production fulfillment. See [customization and production boundaries](./docs/customization.md#正式商城人工加工) for advanced capabilities and launch boundaries.

## Developer docs

| Document                                                                                              | Contents                                                  |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [Architecture](./docs/architecture.md) / [Storefront map](./docs/storefront-map.md)                   | Project structure, data and business boundaries           |
| [Product customization](./docs/customization.md) / [Service actions](./docs/customization-actions.md) | Product customization and internal interfaces             |
| [Authentication](./docs/email-auth.md) / [Payments](./docs/payments.md)                               | SMTP, OAuth, signatures, callbacks and simulated payments |
| [Product search](./docs/storefront-product-search.md)                                                 | Redis Search, indexing and cache                          |
| [Product introduction](./docs/dynamic-product-pages.md)                                               | Reusable dynamic resources, build and preview             |
| [Storefront rendering](./docs/storefront-rendering.md) / [Realtime](./docs/realtime.md)               | ISR, SSR and state refresh                                |
| [Mobile API](./docs/mobile-api.md) / [Mobile sessions](./docs/mobile-session.md)                      | Interface and authentication contracts                    |

## Screenshots

### Product introductions and design

<div align="center">

<img src="docs/screenshots/admin-product-dynamic-editor.png" alt="Dynamic product introduction editor: TSX and CSS source with live preview" width="880" />

<sub>Product introduction editor · concept product example</sub>

</div>

|                                  Buyer personalization                                   |                                      Visual design editor                                      |
| :--------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/customization.png" alt="Buyer personalization" width="440" /> | <img src="docs/screenshots/admin-artwork-editor.jpg" alt="Visual design editor" width="440" /> |

<details>
<summary><strong>More storefront interfaces</strong></summary>

|                               Product search and suggestions                               |                              Shopping cart                              |
| :----------------------------------------------------------------------------------------: | :---------------------------------------------------------------------: |
| <img src="docs/screenshots/search.png" alt="Product search and suggestions" width="440" /> | <img src="docs/screenshots/cart.png" alt="Shopping cart" width="440" /> |

|                               Order management                               |                              Authentication                              |
| :--------------------------------------------------------------------------: | :----------------------------------------------------------------------: |
| <img src="docs/screenshots/orders.png" alt="Order management" width="440" /> | <img src="docs/screenshots/auth.png" alt="Authentication" width="440" /> |

<div align="center">

<img src="docs/screenshots/home-gray-mode.png" alt="English storefront · Grayscale mode" width="880" />

<sub>English interface · Grayscale mode</sub>

</div>

</details>

<details>
<summary><strong>More operations interfaces</strong></summary>

|                                      Order analytics and revenue trends                                       |                                       Product analytics and sales trends                                        |
| :-----------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-overview-orders.png" alt="Order analytics and revenue trends" width="440" /> | <img src="docs/screenshots/admin-overview-products.jpg" alt="Product analytics and sales trends" width="440" /> |

|                                    Product variants and galleries                                     |                                      Home-page category management                                       |
| :---------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-product-sku.png" alt="Product variants and galleries" width="440" /> | <img src="docs/screenshots/admin-home-categories.jpg" alt="Home-page category management" width="440" /> |

|                                   Multilingual document management                                    |                                   Shared design library                                   |
| :---------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/admin-documents.jpg" alt="Multilingual document management" width="440" /> | <img src="docs/screenshots/admin-artworks.png" alt="Shared design library" width="440" /> |

<div align="center">

<img src="docs/screenshots/admin-logs.png" alt="Log diagnostics · demonstration data" width="880" />

</div>

</details>

These screenshots show a demonstration environment and sample data, not actual sales or production acceptance results.

## License and disclaimer

The project code is provided under the [MIT License](./LICENSE). This is an independent learning and open-source demonstration, not an official Xiaomi product. Third-party brand marks, images, fonts and assets remain the property of their respective owners; the code license does not grant rights to redistribute those assets. Review asset permissions before public release.
