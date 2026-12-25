# 内置商品定制：Next.js Server Actions

The merged MiShop application uses its existing same-origin Next internal Server Action protocol for native design administration. The old 55 JSON/business Route Handler files (90 method exports) are removed; no catch-all or old JSON compatibility aliases are mounted. The client calls named operations from `customization/services/rpc-actions.ts`, retaining typed UI adapters and existing domain validation. Admin artwork CRUD/categories, all resource categories and relations, fonts/catalog/variants, image effects, plan images, metadata-only music, host SKU lookup and durable import jobs use those named actions. Buyer selection validation is a separate `services/customization-preview.ts` action; it validates only a published revision/SKU and does not create an order, take payment, or create a print job.

## Security and limits

Each admin action independently rechecks MiShop session and catalog permission; reads require catalog read, writes and import-job polling/history require edit. The method's access is a server-owned constant, not caller input. Next's own Origin/Host checks and cross-site/origin defense remain. The JSON and multipart application limit stays 20 MiB; image/font upload has the previous inner 8 MiB and signature/image pixel checks. Next Server Action decoding has a global 22 MiB transport ceiling to allow serialization overhead; every native action still enforces the narrower application limit. Public published preview input is bounded to 110000 bytes and the same origin. Structured results preserve error codes and request IDs. Aborting a client wait discards stale results; an already-dispatched Server Action may still finish.

## Four retained GET routes

The design JSON export is now returned by the authenticated named Server Action and downloaded via a local browser Blob URL. The two unused v1 resource aliases and both export GET routes have been removed, leaving only actual binary delivery:

- `/api/customization/media/[key]` (private stored images/fonts)
- `/api/customization/google-font/[key]` (private generated/downloaded Google Font bytes)
- `/api/customization/public-preview/[productId]/[revision]/assets/[key]` and `.../mockups/[key]` (scoped published resource proof).

The existing MySQL resource/design/config data has no references to the four deleted paths. The canonical private URLs remain because saved documents reference them, and their browser-native binary lifecycle avoids large Server Action payloads. Role checks and private cache policy remain in `customization/server/api/binary.ts`. Public resource handlers retain published revision/asset checks.

The merged application did not previously mount a storefront upload endpoint. The existing buyer-upload transport remains isolated and unchanged for now, rather than mistakenly routing anonymous buyers into admin upload or opening unscoped storage. Published native preview/checkout validation supports only explicitly allowed current selection types. Future buyer media upload needs its own ownership, MIME/size, lifecycle and print-proof contract; this migration does not enable it. No audio provider, legacy payment, production or live database operations were added.

## Regressions

`vp test customization/server/api/rpc/policy.test.ts customization/server/api/rpc/route-inventory.test.ts customization/server/api/request-policy.test.ts --run` checks guards, bounded argument/FormData behavior, and exact resource-only route inventory. `MISHOP_NATIVE_RPC_FIXTURE=1 bash scripts/test-native-rpc-fixture.sh` uses a stripped temporary app and disposable loopback MySQL; it checks source through actual browser Server Actions, DB readback and preview behavior, not live data or operating services.
