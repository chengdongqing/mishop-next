# Native customized product detail

The host product remains authoritative for SKU, base price and stock. The admin
detail route `/admin/customization/customized-products/:id` now includes a
private live composition workspace. It reads the selected draft design documents
using the authenticated native artwork endpoint and renders them using the same
native artwork/form engine as the storefront (no second commerce record).

- Choose the real host SKU to observe its assigned design/template rule.
- Edit sample imagery, placements, perspective, crop, overlay and SKU applicability
  using the dedicated mockup dialog. Applying updates the in-memory draft; save
  the draft to persist it. Refresh reloads current design documents.
- Generate an actual WebP sample from the live native artwork and sample image,
  or a PNG design preview. Downloads use local Blob URLs, released on close.
- Simulated cart validates visible form fields and captures their current display
  answers, selected template, quantity and actual host base price. The displayed
  subtotal excludes customization add-ons; no cart/order/payment/stock mutation
  or image upload is performed by generation or simulation. Explicit admin
  mockup image upload is a separate, authorized resource operation.
- Preview images are not production print proofs. Existing publication/checkout
  readiness guards remain unchanged.

Regression: `MISHOP_NATIVE_ADMIN_COMPOSITION_FIXTURE=1 bash scripts/test-native-admin-composition-fixture.sh`
uses an isolated disposable loopback MySQL database and Next app. It verifies the
actual detail route, native conditional text SVG, synthetic sample upload,
applied real mockup, WebP/PNG Blob image dimensions, simulated cart capture and
unchanged commerce counts/stock. No user database or real payment is involved.
