# POD order-event outbox and production callback (development contract)

MiShop owns its products, SKU prices/inventory, confirmed orders and checkout. POD owns its native buyer customization records, renderer jobs and actual output files. No service queries or writes the other's business database. The host sends only an immutable opaque customization reference, design revision and digests together with order/line/SKU identity and quantity. It does not send recipient identity, address, raw customization answers, payment details, prices or file URLs.

## Safety gate

**Off by default.** Migration `026-pod-order-event-outbox.sql` adds three separate integration tables only and has not been applied to the existing MiShop development database. Before enabling a future deployment, back up/quiesce the database, apply in isolation first, verify and configure both applications. No automatic migration, payment, customer order, print provider, shipping or stock changes are done by these routes.

The present payment notification routes are explicitly **demo** callbacks without verified payment-provider signatures and never enqueue POD events. `confirmPaidTransaction` supplies an internal atomic post-confirmation hook for a future separately reviewed provider adapter. Actual order staging in this release is restricted to `confirmIsolatedPodPayment` and the explicit `NODE_ENV=test`, `MISHOP_POD_EVENT_DB_TEST=1`, disposable local `mishop_test` fixture; no HTTP route calls it. It verifies the order was confirmed paid and its log exists, uses the trusted stored immutable customization snapshot, and commits the status/event transaction together. Legacy/simple or missing native references fail closed. An accepted buyer preview receipt is not a print certificate and cannot enable checkout; native-bound SKUs are guarded against ordinary and legacy-mode purchase even when the preview integration is stopped.

Future verified payment provider integration must validate signature, order reference, payment amount and production readiness before exposing an actual trusted staging path. No existing unpaid order is queued by polling, and no historical paid order is automatically backfilled.

## Signed pull subscription

For local development only (same exact loopback hostname, scheme and different explicit ports):

```dotenv
MISHOP_POD_ORDER_EVENTS_ENABLED=true
MISHOP_POD_ORDER_EVENTS_SCHEMA_READY=true
MISHOP_POD_EVENT_HOST_ORIGIN=http://127.0.0.1:3100
MISHOP_POD_EVENT_POD_ORIGIN=http://127.0.0.1:3000
MISHOP_POD_EVENT_SECRET=<separate random 32-byte base64url secret>
```

Do not set these on the existing live development config before approval. POD's worker is the caller: it claims one pending event by signed JSON POST to `/api/plugins/pod/order-events/claim` with body `{"v":1}`. This avoids unsolicited outbound host requests, shared queues, and direct cross-database access. Each claim leases an event for 60 seconds. A crashed POD worker can retrieve the same event after lease expiration; attempts are bounded to eight. POD's unique event ID must deduplicate job acceptance and file creation; the host has a unique order-item/event-type identity. A successful accepted callback marks delivery acknowledged. Exhausted events require an explicitly authorized operational retry/review, not silent infinite dispatch.

Requests and successful responses are signed over raw UTF-8 JSON. The headers are `x-pod-event-timestamp` (Unix seconds), `x-pod-event-nonce` (32–64 lower hex), and `x-pod-event-signature` (HMAC-SHA256 lower hex). The signing string is newline-separated:

```
mishop-pod-event-v1
pod->mishop
<issuer exact origin>
<audience exact origin>
POST
<exact API path>
<timestamp>
<nonce>
<sha256(raw body) lower hex>
```

Response direction is `mishop->pod`, issuer/audience reversed. Sign the exact response body, not a reserialized object. The receiver validates exact configured origins, method/path, JSON size, time within 60s, constant-time signature and durable atomic nonce consumption; a retry uses a **new nonce**. No browser cookies, query keys or arbitrary URLs are accepted. Use independently generated secrets (not SSO/Auth secrets). This local handshake is not a public production API policy.

Claim response `{v:1,event:null|OrderPaidEvent}` contains the fields defined in `modules/pod/order-events/protocol.ts`. POD must look up its own stored immutable `customizationId`, compare campaign/product/SKU/revision, selection/snapshot digests, and verify the order-event identity, not rebuild from browser input. A late retry or duplicate event never creates another order or changes its quantity.

## Production status callbacks

POD posts signed `ProductionCallback` to `/api/plugins/pod/order-events/callback`. It must bind exact event/customization/revision/selection and snapshot digests. Valid progress is queued → accepted (sequence 1) → rendering (2) → outputs_reported (3); failure is terminal from accepted or rendering. Sequence numbers increment exactly one. The same previously accepted sequence with the same canonical content, freshly signed with a new nonce, returns `{v:1,accepted:true,duplicate:true}`; a conflicting duplicate, wrong identity, stale/replayed nonce or skipped/backwards transition is rejected. The callback and its monotonic state update commit together.

Outputs are bounded POD-owned opaque 48-hex file IDs, SHA-256, MIME (PNG), bytes, raster dimensions, DPI and artwork/template/print-area identifiers. **Outputs reported** is an authenticated remote report, not independent proof that all required areas satisfy production requirements; MiShop does not fetch arbitrary URLs, receive original bytes in callbacks, auto-pay, mark orders fulfilled or trigger shipping. Future file retrieval should use a separate authenticated, versioned POD file API authorized to the order and verify actual bytes against the reported digest before fulfillment.

Tests: `vp test modules/pod/order-events` runs pure protocol and mocked HTTP tests; dedicated real MySQL fixture only use fresh local empty DB and explicit guards `MISHOP_POD_EVENT_DB_TEST=1 EMPTY_CHECKOUT_DATABASE_URL=mysql://...@127.0.0.1:<isolated-port>/mishop_test vp test modules/pod/order-events/outbox-db.test.ts`. Do not point this at any configured development/business database.
