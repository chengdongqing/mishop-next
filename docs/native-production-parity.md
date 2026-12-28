# Native production parity: verified subset and rollout boundary

This is the single-project MiShop customization implementation, not an external
plugin or a separate POD database. The actual migrated development design library
contains all seven legacy designs and their approved referenced media; the old
standalone checkout/products/campaign records were intentionally excluded.

## 正式商城人工加工

显式设置 `MISHOP_NATIVE_CHECKOUT_ENABLED=true` 并配置规范 HTTPS `AUTH_URL` 后，前台可以对已发布且符合 SKU 版本范围的定制商品加购与结算。正式定制结算要求变更请求来自商城同源，反向代理应保留商城 Host。隔离测试与模拟支付沿用各自的本地限制。真实支付仍按支付模块独立配置、核价和验签。

订单保存发布版本、SKU、买家选择、经过服务端核对的图片引用和报价。同一发布版本的印刷尺寸随订单冻结。缺少已发布尺寸，或经过授权的素材触发已知渲染限制时，允许订单进入人工加工。无效选择、无效资产所有权和完整性错误仍阻止订单进入结算。

配货管理员在已验签到账并待配货的订单详情点击「生成生产 PNG」。配置 `MISHOP_NATIVE_RENDER_ORIGIN` 为同一实例的独立回环 HTTP 地址，例如 `http://127.0.0.1:3000`，并设置独立的 `MISHOP_NATIVE_RENDER_SECRET` 和本机 Chromium 可执行文件 `CHROME_EXECUTABLE`。渲染复用原有印刷计划、画布和 PNG 校验，检查像素尺寸与 DPI。输出使用已有 `native_print_jobs` 和 `native_print_outputs` 表。后台按订单及明细授权下载，原始买家图片沿用既有授权下载入口。预览图仅用于视觉核对。生成 PNG 不会推进配货、发货或调用生产设备。

## Local development status (2026-12-26)

The dated static proof below remains a historical isolated proof, not a production release. Current native development checkout can exercise a logged-in buyer’s cart, immutable order configuration, stock and explicit simulated payment through the existing loopback-only development gate. All such native lines carry a frozen `localTest` marker and are permanently ineligible for production printing or fulfillment. A known and explicitly classified print-geometry or source-resolution limitation may be marked blocked for this local business-flow test; it is not a print result, and private/unapproved/changed resources, invalid selections and unknown exceptions remain rejected.

The subsequently implemented buyer image flow stores exact original raster bytes separately from normalized server-cropped print/preview bytes, verifies ownership, scope and hashes, and provides authorized order-original downloads (migration 042). Published font and color choices and selected template/text/option fees are server-resolved and frozen in order snapshots. These specific components have isolated regression coverage; they do not certify arbitrary imported designs or separate additional-product fulfillment. The remaining work below should be read in that context.

## Verified 2026-12-25 (isolated synthetic fixture)

Run `MISHOP_NATIVE_STATIC_PARITY_FIXTURE=1 bash scripts/test-native-static-parity-fixture.sh`
only when the machine is available for one disposable MySQL/Next/browser sequence.
It starts a uniquely named loopback-only synthetic database, copies source without
local environment files, creates a synthetic render-only job, and removes its
own server/container/snapshot on exit. It does not place or pay an order.

The complete focused run passed:

- Original native ArtworkMockup SVG → Blob → Canvas → real 400×300 PNG at
  300 DPI, using an explicitly approved bundled Geist WOFF2 font (no system-font
  fallback); curve/stroke accented text, skew text and wrapped paragraph had
  557, 361 and 1,021 sampled dark ink pixels respectively. Synthetic approved
  repositioned and shared raster both appeared at expected coordinates.
- Native multi-template conditional choice, actual buyer text/clipart, verified
  selection and scoped asset access passed.
- Current admin mockup upload, geometry, crop/SKU settings and publication passed;
  actual Dog→Cat live SVG changed 20,728 pixels.
- Actual perspective matrix transformed all four approved corners; approved overlay
  orientation and live base/overlay pixels passed; actual native WebP export was
  600×450, quality .3 produced 2,922 bytes and .95 produced 14,498 bytes.

This does not claim actual advanced customized cart→payment→order→print proof for
the new candidate. The synthetic core checkout/300DPI test is separately verified;
advanced per-SKU/physical profile replay with the final source remains a later
serial integration check.

## Candidate capability manifest and safety boundary

`materializePrintPlan(..., {experimentalStaticParity:true})` emits the explicit
`native-static-experimental-v1` render profile. The ordinary production caller
does NOT set that option. No environment flag activates this candidate in the
live app. The render-only fixture is the sole explicit caller; it requires
`MISHOP_NATIVE_STATIC_PARITY_TEST=1`, existing synthetic native checkout test
guard, exact isolated loopback MySQL db `mishop_test` and protected render secret.
The candidate constructor rejects production/Vercel and requires either a unit-test
environment or the explicit static parity test flag; the private render route
also rejects candidate profiles unless that flag and the existing isolated DB
guard are both satisfied.
This isolated candidate stays separate from the manual production workflow above.

The tested candidate may graduate after a rollout review of its exact approved
source/selection/asset manifests and the native per-SKU checkout proof:

- Static ordinary text/paragraph with a decoded approved exact embedded font
  and a matching Unicode cmap. Text glyph coverage is checked in bounded
  OpenType/WOFF/WOFF2 format 4/12 tables. Real accented Latin raster and missing
  glyph rejection were verified; synthetic cmap covers a CJK code point as
  a parser test only, not a real CJK PNG proof. This is not a universal emoji,
  Unicode variation selector or complex-shaping certification.
- Bounded static curve radius [-200,200] excluding zero when enabled,
  skew [-60,60], verified fill/stroke and stroke width; no shadow, dynamic
  auto-scale, date, font/color selector, text background or multiple-control
  expansion is newly authorized. The native renderer loads exact approved fonts
  before mount and checks actual transformed text ink inside the physical print
  region; no screenshot approximation.
- Acyclic authored group graph flattened because the original native layer
  coordinates are absolute (group is an organizing node, not a second parent
  transform). Exact clipart/clipart-group selection and relative reposition,
  flip, plus a direct shared static/clipart source may be materialized into the
  same native SVG geometry; require matching approved image dimensions/hash,
  sufficient source pixels for actual DPI, and valid bounds. Nested shared
  chains, dynamic buyer uploads, custom-shape crop masks, maps, image text,
  unverified SVG/remote media or other external services remain rejected.

Reference: [W3C WOFF2 specification](https://www.w3.org/TR/WOFF2/) and
[OpenType cmap specification](https://learn.microsoft.com/en-us/typography/opentype/spec/cmap).
Cmap validation does not replace browser font decoding or a license check. A
system/default font with no embedded licensed asset remains unsupported for print,
not silently replaced by Geist or extracted from the user's computer. A merchant
must choose or approve an actual licensed/open font file with the intended glyph
coverage; if the font identity changes this is an explicit revised design, not an
invisible fallback.

## Seven imported design blockers (aggregate read-only legacy data inspection)

Design IDs only, no design content or user records:

| Legacy design ID | Static producer blockers noted                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| 4                | 1 text without embedded approved font                                                                    |
| 5                | 1 text without embedded approved font                                                                    |
| 12               | 1 text without embedded approved font, 1 photo-upload layer                                              |
| 51               | 16 texts without embedded approved fonts, condition fixture                                              |
| 1060             | 14 nested children, 1 group, 3 paragraph, 3 stroke, 15 reposition, 9 upload-photo, 2 shared-image layers |
| 1479             | 4 image reposition configurations                                                                        |
| 1643             | 2 image reposition configurations, 2 text layers without embedded approved fonts                         |

Static features demonstrated in the synthetic candidate do not by themselves
make any original design production-approved. Existing artwork dimensions/asset
resolution, publication, exact selected SKU/template, licensed font, all other
features and physical print settings must be verified against that specific
design. Do not alter original designs to gain a passing test.

## Remaining work

1. Review the candidate's exact supported subset, then wire only an explicit
   isolated profile into the host native selection/print pipeline and verify
   current per-SKU/template/physical configuration through order snapshots,
   idempotent paid fixture transition and actual 300 DPI native PNG. No real
   payment or external fulfillment.
2. Verify the implemented authenticated buyer photo direct upload and crop
   against each design-specific production profile and pixel density. The
   private upload ownership/hash/retention mechanism and original download
   are implemented; unverified reposition/masks and external image effects
   remain blocked. Never expose generic media keys or permit cross-buyer access.
3. Remaining dynamic native controls (text autoscale, date, neon/calendar and
   unverified group-control transforms) require separate parity fixtures.
   Published font/color selection validation and stable supported rendering
   have focused regression coverage, not universal glyph/layout certification. Map needs an authorized configured service with attribution,
   deterministic approved raster and print resolution; music remains metadata
   only unless an independently authorized local preview is supplied. Neither
   external service nor buyer media is silently fetched or exposed. Do not
   relax guards simply to make publication succeed.
4. Template, text-character and option add-on fees now use actual published
   rules, server-authoritative locked host SKU prices, price reconfirmation
   and immutable order pricing. Separate additional-product SKU linkage,
   stock/fulfillment/refund coordination and authentic paid native transitions
   remain outside the verified scope. None of the seven legacy designs had an active fee
   or additional-product flag in the inspected source; the general legacy
   functionality remains a real parity requirement. See
   [native-addon-pricing.md](native-addon-pricing.md).

Keep the original POD/common UI projects until the remaining required scope is
verified or the user explicitly accepts omissions. Preserve the old project and
SQLite/media backups; no permanent deletion merely because this synthetic subset
passed.

## Single-project completion and archive checklist

- [x] Native admin editor, design/resource storage, host product configuration,
      shared navigation/UI and authenticated APIs in one MiShop project.
- [x] Actual additive legacy design/resource/media migration; original host
      tables/counts preserved; seven design IDs, 794 referenced blobs, verified source
      digest and private backups. Old commercial duplicates intentionally excluded.
- [x] Core isolated checkout/order/physical PNG history and actual static
      candidate/flat/perspective/WebP proofs as detailed above.
- [ ] Final advanced host checkout/immutable per-SKU revision + physical profile
      with approved static candidate through the synthetic paid transition.
- [ ] Required buyer-upload, dynamic controls and add-on fee/order/stock/refund
      parity, or explicit user acceptance of those omissions; verify individual
      imported designs and correct approved fonts.
- [ ] Final self-contained dependency audit and one isolated smoke with the old
      project paths not available. Confirm no running process references either
      old directory and no local tarball/sibling project requirement.
- [ ] Archive both old repositories including dirty/untracked source, Git
      history, required SQLite/media and config references, as private reversible
      local archives (with hashes and permissions) after user acceptance. Do not
      transmit secrets or delete the only copy. Move old project directories to a
      reversible archive/Trash only after verified host smoke and user-authorized
      cleanup; do not permanently delete during this migration.
