# 内置商品定制：Next.js Server Actions

MiShop uses named same-origin Next.js Server Actions. Native business actions now take direct typed inputs rather than synthetic REST parameters, URL search parameters or request bodies. Of the former 90 exports, 85 remain live typed operations; five unreferenced public wrappers were removed (older design-file import/status, individual artwork category read, import-job detail/repair). Internal domain operations remain separately owned. The old 55 JSON business routes are not mounted.

The design library, categories, assets, clipart/resources, fonts, image effects, metadata-only music, host SKU projection and durable import jobs use `src/customization/services/rpc-actions.ts`. Canonical DTOs are validated on the server and editor renderer compatibility stays in its UI adapters. The UI adapter returns actual typed success data, not invented HTTP codes/messages/timestamps. Native product binding/list/detail/save/publication/delete and catalog-image import use the named MiShop service `src/services/customization-bindings.ts`. Native buyer upload, preview validation, current purchase and fee quote use the existing MiShop named actions; the old non-mounted storefront upload path and Ajax dependency are removed. Admin design preview uses local transient image input and authenticated admin image effects; actual buyers only use their scoped authenticated upload action.

## Security and limits

Each admin action independently rechecks MiShop session and catalog permission; reads require catalog read, writes and import-job polling/history require edit. The permission scope is fixed on the server and never supplied by a caller. Next's own Origin/Host check and cross-site/origin defense remain. JSON/direct typed arguments and multipart application data are bounded to 20 MiB; image/font upload retains its 8 MiB and signature/pixel checks. Next Server Action decoding retains its transport ceiling. Public preview validation remains constrained to the exact published revision/SKU and 110000 bytes. Structured errors retain code, request ID and field issues; UI adapters do not expose raw server exceptions. Aborting a local waiter does not cancel an already submitted server mutation.

## HTTP remains where appropriate

The five native customization resource GET handlers are retained:

- `/api/customization/media/[key]` and `/api/customization/google-font/[key]`: authorized stored image/font bytes;
- `/api/customization/public-preview/[productId]/[revision]/assets/[key]` and `.../mockups/[key]`: verified published asset revision and byte integrity;
- `/api/customization/buyer-uploads/[id]/preview`: authenticated owner's private image.

The authorized `/api/admin/orders/[orderId]/buyer-uploads/[id]` original-order image download, signed production worker claim/callback, payment webhooks and authentication HTTP protocols remain request handlers. Binary asset delivery does not pass through a Server Action. Design JSON export remains a named guarded action and local browser Blob download. No real external payment or production was enabled by the RPC migration.

## Verification

`vp test src/customization/server/api/rpc --run` covers actual UI service→named action→authorized domain contracts, direct data/size validation, image FormData, cross-site origin and the exact binary-only route inventory. Unit/component regressions also cover native purchase handoff and canonical text answers. Browser/native DB interactions remain separately testable in an isolated environment; no merchant data is mutated by these tests.
