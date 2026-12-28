# MiShop mobile API v1

Transport adapters live in src/services/mobile-api, security/challenge primitives in src/modules/mobile-api, and thin route exports in src/app/api/v1. Existing commerce modules and web service methods remain the authoritative business rules.

This versioned JSON API supports Android, iOS and Compose mobile Web while
retaining the commerce rules used by the storefront. No API key, internal
database credential or payment credential belongs in a mobile build.

## Authentication and browser deployment

New clients should follow [Mobile session v1](./mobile-session.md) for rotating refresh credentials and same-origin browser cookies. The following describes compatibility mode without the new header.

- Native or independently hosted Web: `POST /api/v1/auth/login` or email-code
  login; send `Authorization: Bearer <accessToken>` on private requests.
  The encrypted token uses a distinct audience/salt, absolute 30-day limit
  and the existing tracked-session registry (idle expiry, device revocation,
  account disable and password change all apply). Keep native tokens in
  platform-protected storage; never log, place in URLs, or persist in browser
  localStorage. All production transport must use HTTPS.
- For Compose mobile Web **with QR login**, serve its release files under
  `/mobile/` on the same origin as Next.js (for example, copy the generated
  static release directory to `public/mobile/` and preserve its relative
  asset paths, or configure a reverse proxy), and use relative/same-origin
  URLs for API/media. Proxy the existing storefront and `/api/v1/*` to the
  same HTTPS origin. Set `AUTH_URL` to that public origin. For local browser
  testing use the same host+port; static release files may be hosted by the
  local Next server. Do not set `Access-Control-Allow-Credentials` for a
  separate origin. Independent dev-server Web uses Bearer only and explicitly
  configured `MISHOP_MOBILE_WEB_ORIGINS`; loopback ports are allowed during
  development.
- Same-origin Web also accepts its existing Auth.js cookie **only** for an
  actual same-origin request (validated Origin/Fetch Metadata), with session
  revocation checked. Invalid Bearer never falls back to cookies. Cookie
  requests do not return a bearer token. Logout revokes the tracked session.
- Authentication, QR and private data responses are not cacheable.

### QR sign-in

1. Browser `POST /api/v1/qr-login` body `{"agreed":true}`. Returns
   `{id,expiresAt,code,qrPayload,qrImageDataUrl}` and a separate HttpOnly,
   SameSite=Strict browser secret cookie. The challenge expires in 120 seconds.
2. Show the PNG and the separate six-digit code. Phone scans
   `mishop://login?challenge=<64 hex>`, and, while authenticated, calls
   `GET /api/v1/qr-login/{id}` with Bearer. It receives only browser/device,
   server origin, expiry and status; **not** the confirmation code or secret.
3. Phone shows the target device/origin, explicitly asks whether the user
   initiated this sign-in, asks for the browser's six-digit confirmation code,
   then posts `{"confirmed":true,"code":"123456"}` to
   `POST /api/v1/qr-login/{id}/approve`. Five wrong codes destroy the
   challenge. Atomic approval cannot be reassigned to another user.
4. Browser polls same-origin `GET /api/v1/qr-login/{id}` every ~2 seconds.
   Status `pending` or `approved`; missing/expired challenge 404.
5. Browser posts `{}` to `POST /api/v1/qr-login/{id}/complete`.
   The browser-secret-bound challenge is consumed atomically, originating
   phone session revalidated, and a new ordinary tracked Auth.js session
   created. The request cannot be replayed. Browser subsequently calls
   `GET /api/v1/me` with same-origin credentials and **no Bearer**.
   The original Next.js login page also offers this flow.

## OAuth browser handoff (native and Web)

Provider availability is read from the existing Auth.js configuration
(`GET /api/v1/auth/providers`, booleans only). No provider secrets or signing
keys leave the backend. WeChat and Alipay web authorization require the
already-approved HTTPS origin and provider credentials; if absent, the API
returns `provider_unavailable` and clients disable that option.

For native/system-browser handoff:

1. Generate a random RFC 7636 PKCE verifier (43–128 allowed ASCII
   characters); compute SHA-256 and encode digest base64url without padding.
2. POST `/api/v1/auth/oauth/start` with
   `{provider:"wechat"|"alipay"|"github"|"google",codeChallenge,agreed:true}`.
   Show returned six-digit `code` in the app and open the server-relative
   `browserPath` in the system browser. The challenge expires in 5 minutes.
3. Browser uses the selected **existing** OAuth sign-in action and
   Auth.js/provider callback. The signed-in account is displayed; the user
   must enter the phone's independent verification code and explicitly
   approve. Neither the code nor the PKCE verifier is in the browser URL.
4. App polls `POST /api/v1/auth/oauth/{id}/exchange` using JSON
   `{codeVerifier}`. Correct proof returns `{status:"pending"}` until
   approved; then atomically consumes and returns
   `{status:"approved",accessToken,expiresAt,user}`. Incorrect proof,
   expiry, or replay receives 404. Source browser session is checked under
   the existing per-user transaction lock before issuing a new device session.

For same-origin Compose Web, the same flow works, and regular Next OAuth
sign-in is also available via existing browser routes. OAuth handoff is
separate from QR browser login; it never follows a user-supplied redirect
or puts a bearer in a link.

## Contract conventions

Resource nouns are plural, nested order/line actions express an explicit
command, and GET never changes commerce state. Existing public product search
is intentionally backwards compatible. Login/send/reset endpoints have
Redis-backed aggregate and per-subject admission; QR/OAuth approvals cap
incorrect confirmation codes to five and rate-limit approval/exchange.

Order creation optionally accepts a client-generated `Idempotency-Key`
(16–128 ASCII URL-safe characters, e.g. a UUID). Keep the same key for an
identical retry, never reuse it when address or expected lines change.
Concurrent duplicates receive `409 request_in_progress`; matching completed
requests return the original order ID for 24h, changed payload with the same
key receives `409 idempotency_conflict`. The original transactional cart lock,
expected line snapshots, inventory and promotion reservation are authoritative.
The retry record is best-effort durable through Redis; if a response is lost or
service is unavailable, reconcile by refreshing the authenticated order list
before another submission. Do not silently retry a financially consequential
transaction.

## Contract

Prices and decimal amounts are strings, IDs numbers, timestamps ISO JSON
strings. All errors use appropriate HTTP status and `{error,message?}`.
400 invalid request; 401 missing/expired/revoked authentication; 403 invalid
origin/disabled account; 404 missing/inaccessible resource; 409 business
state conflict; 429 rate limits; 503 service unavailable. Do not treat these
as success. JSON mutations require `Content-Type: application/json`. Empty
POST actions send `{}`. Collection pagination returns
`{page,pageSize,totalPages,total,items}`, page size 20 unless stated otherwise.

| Method       | Path under /api/v1                       | Request / result                                                                                                                                            |
| ------------ | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET          | /products                                | `q,categoryId,onlyAvailable=0/1,orderBy,page`; public paginated product summaries and searchDegraded                                                        |
| GET          | /products/{id}                           | `{product,launch,nativeRequired,nativeAvailable,flashOffers}`; product has live SKUs/stock/attributeRevision                                                |
| GET          | /products/hot                            | `{items:string[]}`                                                                                                                                          |
| GET          | /flash-sale                              | optional skuId; `{items:FlashOffer[]}`                                                                                                                      |
| GET          | /flash-sale/{id}                         | `{offer:FlashOffer}`                                                                                                                                        |
| GET          | /product-launches                        | `{items:LaunchCard[]}`                                                                                                                                      |
| GET          | /legal/{kind}                            | locale=zh-CN/zh-TW/en/ar; `{document}`                                                                                                                      |
| GET          | /categories                              | optional parentId=0; `{items:[{id,name}]}`                                                                                                                  |
| GET          | /home                                    | locale?; banners, promotions, subBanners, quickLinks, bricks, categories, recommendations, flashOffers, productLaunches                                     |
| GET          | /products/recommendations                | limit 1..20, productIds (up to 8 comma-separated), excludeProductIds (up to 100), categoryId?, cartStyle=0/1; `{items}`; optional auth for live cart quotas |
| GET          | /regions                                 | optional path=110000,120100; shared existing region tree `{items:[{name,code,hasChildren}]}`                                                                |
| GET          | /products/{id}/reviews                   | page/rating/onlyWithPhotos=0/1; paginated public reviews and summary                                                                                        |
| POST         | /auth/login                              | `identifier,password,agreed:true,timezone?` (identifier is email); `{accessToken,expiresAt,user}`                                                           |
| POST         | /auth/email-code/send                    | email,purpose=login/signup/reset,locale?                                                                                                                    |
| POST         | /auth/email-code/login                   | email,verificationCode,agreed:true,timezone?; same login response                                                                                           |
| POST         | /auth/signup                             | email,password,confirmPassword,verificationCode,agreed:true,analyticsOptIn?                                                                                 |
| POST         | /auth/reset-password                     | identifier (email),password,confirmPassword,verificationCode                                                                                                |
| POST         | /auth/refresh                            | [Rotating sessions](./mobile-session.md) only. Native sends refreshToken, Web sends empty JSON                                                              |
| POST         | /auth/logout                             | Legacy bearer or Auth.js sends empty JSON. Rotating clients use the refresh request format                                                                  |
| GET/PATCH    | /me                                      | `{user}`; patch name,gender?,avatarUrl?                                                                                                                     |
| POST         | /me/avatar                               | multipart file (PNG/JPEG/WebP, 5 MiB); `{avatarUrl}`                                                                                                        |
| GET          | /me/stats                                | `{stats}`: pendingPaymentCount, pendingShipmentCount, pendingDeliveryCount, pendingReviewCount, afterSaleCount, favoriteCount                               |
| GET/POST     | /cart                                    | `{items}`; add SKU by skuId/attributeRevision?/quantity/checked?/flashItemId?/flashUnitPrice?                                                               |
| POST         | /cart/merge                              | `Idempotency-Key` required; `{items:[{clientId,skuId,quantity,attributeRevision?,flashItemId?,flashUnitPrice?}]}`; per-item outcome                         |
| PATCH/DELETE | /cart/{id}                               | update quantity and/or checked; delete                                                                                                                      |
| PATCH/DELETE | /cart/selection                          | checked boolean; delete selected                                                                                                                            |
| POST         | /cart/{id}/price                         | previousItemId,previousPrice,nextItemId (nullable),nextPrice                                                                                                |
| GET          | /checkout                                | `{ok:true,data:{products,summary}}` or `{ok:false,issues}`                                                                                                  |
| GET/POST     | /orders                                  | q/status/page; create `{addressId,expected:[{id,skuId,quantity,price,attributeRevision?,lineKey?,flashItemId?}]}`, returns `{id}`                           |
| GET          | /orders/{id}                             | `{order}`                                                                                                                                                   |
| POST         | /orders/{id}/cancel, /receive, /hide     | empty JSON; original state and ownership guards                                                                                                             |
| GET          | /orders/{id}/payment                     | read-only `{providers,payment:{status,paymentTime,paymentMethod},webPath}`                                                                                  |
| GET/POST     | /addresses                               | items; submit recipientName,recipientPhone,city:[{name,code}],address,label?                                                                                |
| PATCH/DELETE | /addresses/{id}                          | same address fields; delete                                                                                                                                 |
| GET/POST     | /favorites                               | items; add skuId                                                                                                                                            |
| DELETE       | /favorites/{productId}                   | remove product                                                                                                                                              |
| GET/POST     | /orders/{id}/after-sales                 | items; reason,expectedKind=refund/return_refund                                                                                                             |
| PATCH        | /after-sales/{id}                        | action=withdraw; or action=ship-return/company/tracking                                                                                                     |
| GET          | /orders/reviews                          | `{items}`, pending review orders                                                                                                                            |
| GET/POST     | /orders/{id}/review                      | orderReview/items; packagingRating/speedRating/serviceRating/content?/isAnonymous                                                                           |
| POST         | /orders/{id}/review/products/{productId} | rating/content?/isAnonymous; or multipart payload JSON + repeated photo                                                                                     |

The API reuses server-owned cart/checkout, current SKU/stock/promotion/version,
order ownership/transaction, after-sale transition, review and address rules.
FlashOffer fields: id/sessionId/title/skuId/productId/name/skuName/description/
pictureUrl/price/ordinaryPrice/remaining/perUserLimit/attributeRevision/
startsAt/endsAt/serverNow. Times are epoch milliseconds; do not use client wall
clock as a stock or price authority. Upcoming/ended/out-of-stock offers are not
purchasable. Pass flashItemId+flashUnitPrice and attributeRevision into cart;
server revalidates live flash pricing and quota in the existing transaction.

Avatar uploads accept one `file` field (5 MiB), return an owner-bound `avatarUrl`, and require a subsequent `PATCH /me` with `name` and `avatarUrl`. Profile assignment rechecks ownership. Product review submission accepts either the original JSON or multipart `payload` (the same JSON as a string) and repeated `photo` fields (maximum 10, 8 MiB each, 18 MiB total). Product review photos retain existing owner/moderation access: shared `/api/reviews/photos/{id}` also accepts a verified mobile Bearer without changing browser cookie behavior. Uploads accept PNG/JPEG/WebP only; existing service decodes images, strips metadata, resizes, validates ownership, and stores generated media references.

Custom-design image uploads and payment presentation are currently handled in the existing storefront.
The mobile payment URL is the existing owner-authenticated payment page;
the buyer must be signed in there with the same account. No bearer token or
login secret is appended to the URL. This API **does not** initiate real
payment, use payment-provider credentials, or simulate a financial result.

## Local QA and release boundary

Use a **separate checkout and a dedicated, disposable MySQL database, Redis
instance and media root**. Never set integration-test URLs to a production or
shared development database. Copy the example environment to the isolated
checkout and fill only local database/cache URL, a freshly generated Auth.js
secret, `AUTH_URL` and a unique `AUTH_CACHE_NAMESPACE`. Run `pnpm db:init` only
against that dedicated database, then start Next.js on a loopback-only port:

```sh
pnpm install --frozen-lockfile
pnpm db:init
pnpm exec next dev --webpack --hostname 127.0.0.1 --port 3017
```

Leave all SMTP, real OAuth provider and payment gateway credentials absent in
QA. Use synthetic accounts and test fixtures; test email-code verification by
seeding short-lived synthetic codes into the isolated Redis instead of sending
messages. The QR flow does not depend on third-party OAuth. A configured OAuth
provider still requires its genuine callback configuration and registered app;
local tests cannot certify the external provider login. Payment status can be
verified without initiating any payment. Native payment initiation, external
credential configuration, and production deployment are separate release tasks.

For a same-origin Web test, put the **generated** client distribution at the
QA checkout's `public/mobile/`. This serves the release at `/mobile/index.html`
without modifying the application source or requiring cross-origin cookies.
Run the regular tests with `pnpm exec vp test`. For the new challenge and
idempotency integration tests, use dedicated `TEST_DATABASE_URL` and
`TEST_REDIS_URL` and opt into `MISHOP_MOBILE_QA=1`. For typecheck and build, run
`pnpm exec tsc --noEmit --incremental false` and `pnpm exec next build` in a
separate build copy, not while publishing live assets.

To stop QA, stop only the QA Next.js process (Ctrl-C in its terminal), then
stop the specific containers or local services created solely for QA. Remove
only that disposable checkout, media root and dedicated containers/volumes
if no longer needed. Do not delete the original checkout, existing database,
Redis or uploads. No QA secrets, generated build files, assets or local
configuration belong in Git.

### Mobile guest cart merge

Store guest cart locally, with a stable random `clientId` for each merge intent.
A batch is 1–50 distinct SKU and client IDs, quantity 1–999, no arbitrary price,
customization data, account ID, or checkout state. Start the merge only after
successful login. The actual server cart addition, native customization checks,
SKU attribute revision, availability, stock, flash price and quota are the
original cart service; existing account quantities are incremented, not
replaced, and existing selection state is preserved. `flashUnitPrice` is only
an intent validated against current server quotes.

Send a stable random UUID as `Idempotency-Key` (16–128 URL-safe characters) and
persist the exact request snapshot until acknowledged. Response `items` gives
`{clientId,skuId,status,error?}` for every intent: `merged` is committed,
`rejected` is a known business rejection, `unknown` requires reconciliation.
Remove exclusively acknowledged `merged` lines from the local cart, not newer
edits. Keep rejected ones for explicit correction; after a known rejection,
a newly confirmed changed intent may receive a new random client ID. For an
unknown outcome, fetch the account cart, reconcile with the buyer, and do not
automatically re-add. Same-user batch keys and line client IDs are atomically
claimed in Redis, bind the payload fingerprint and retain receipts 30 days.
Identical keys replay results, changed payloads return 409
`idempotency_conflict`, an in-flight batch returns 409 `request_in_progress`.
Redis must retain durable non-evicted records in production; a missing record
after the retention period or cache loss is not proof a SQL write failed. Do
not reissue old ambiguous intents. No production transaction is initiated by
this merge; original checkout still owns price, inventory, and payment.

`/home` exposes exactly the enabled storefront banner/layout/recommendation
and campaign sources, without demo placeholders. `recommendations` uses the
existing recommendation engine and live stock/availability (same-origin
cookie or bearer may optionally identify the cart viewer; invalid bearer
returns 401, never falls back). Home recommendations remain public/nonpersonal.
