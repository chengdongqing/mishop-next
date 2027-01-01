# RenderLattice integration

MiShop now embeds RenderLattice as a private source-only workspace package at
packages/render-lattice/. The root dependency is workspace:*, linked inside
the same checkout. Next/Turbopack and Vite+ consume the TS source automatically;
no sibling checkout, manual package build, npm publication, or committed dist is required.
The original independent working project is preserved. See [package provenance and sync](../packages/render-lattice/README.md).

## Architecture and scope

- `src/customization/rendering/mishop-adapter/` translates the historical saved
  model to normal library text, shape, image and group scene nodes, resolves
  authorized assets and maps edit intents back to stored anchors.
- Real design and preview Canvas/SVG surfaces, SVG export and approved print
  rendering use prepared library commands. The app owns ordering, subscriptions,
  selection and history, per-layer editing state, URLs, conditions and approval
  checks. Pixel effects are engine code, not SVG snapshots passed into Canvas.
- Calendar language/date/highlight rules and merchant Neon effect IDs remain
  business mappings; generic text/shape/image/group/gradient profiles render
  those features using the library.
- Image masks/crop, perspective, curves, multi-line and multicolor text,
  texture, ordinary shadow and material effects use the library. Shared
  coordinate, text-fitting, zoom and guide math is imported from it. SVG
  material-preset swatches and in-place reposition visuals also use it.
- The host's responsive viewport, React/DOM hit control lifecycle, active
  frame subscription and static-composition scheduling remain MiShop
  integration glue; they are not an alternate drawing engine.
- Dead runtime SVG layer implementations were removed. Historical renderer
  sources retained for explicit migration comparison are isolated under
  `tests/scripts/fixtures/legacy-rendering`; no production code imports them.
  Compatibility APIs for earlier tests call the new retained engine commands.
- The built-in Neon design archive includes the new selectable ID 20 and its
  trusted bundled SVG swatch; preview and original three assets remain
  byte-identical. Its import, repeated import, and re-export are tested in memory.
- No save schema, DB, permissions, checkout, fulfillment or production print
  approval policy was changed. Native print still rejects mismatched rendered
  layers, missing fonts/images and out-of-bounds text.

## Verified integration

The full unit run before the final built-in Neon preset archive correction was
1169 passed, 11 failed, and 68 skipped. The 11th failure was a stale template
color list from the earlier Neon Flow addition. The isolated archive repair
now passes all three related tests. The remaining failures concern unrelated
admin skeleton layouts (4), architecture (2), floor editor (1), SKU editing
(1), product presentation (1), and variant preview (1). No unrelated files
were changed to suppress them.

- Entire project format/lint/type check: 0 errors (warnings remain).
- Actual authored design renderer browser: SVG/Canvas mean channel difference
  0.158; hit testing, edits, allocation-free animation and switching.
- Native snapshot/save thumbnail/export: both Canvas and SVG render exactly
  3717 green texture pixels; strict image/font/texture failures still reject.
- Six actual production text texture cases (single-line, paragraph, editor
  zoom, rotation, skew, left/right alignment and RTL): minimum SVG/Canvas
  glyph overlap 0.876; paragraph 0.997, RTL 0.986; RGB channel error <0.33;
  repeated draws are byte-identical with no repeated glyph mask computation
  and no SVG serialization. The cache is bounded in the independent engine.
- Native layout: paragraph 598x225, three lines, centered top/bottom gap
  13/14px, no pixels outside; legacy/reference SVG matches; complex script
  curve and multicolor tests pass.
- Neon Flow, mode switching, old RGB breathing, fill-flow, deterministic
  loops and frozen capture pass; library native spectrum compared to prior
  SVG averaged roughly 0.216 channel difference. Glyph/blur masks are reused.
- Images: editor flip, opacity, shape/alpha clip, shared map and image-text,
  shared crop, shadow, color, reposition and native-only checks pass.
- Calendar locale, date, heart, crop, shadow and switching pass.
- Actual SVG reposition auxiliary test: 1200 green pixels, x=10→75 without
  changing pixel count; material swatch changes actual pixels when lighting
  elevation changes from 25° to 75°.
- Actual operator ProductionRenderer in-memory approved print region (no DB):
  480×280 PNG, 3 approved groups, 4800 green image pixels and 1206 black text
  pixels with the embedded approved font. Production validation stays active.
- Architecture test already flags two unrelated existing edges:
  infrastructure/realtime → module auth session-cache and charts index/ticks
  circular import; no new RenderLattice source cycles appeared.

Recovery snapshot: sibling `mishop-next-migration-backups/source-before-renderlattice-20270101-180104.tar.gz`
is the complete pre-migration text-source snapshot excluding secrets, data and caches.
Restore selectively if needed, rather than overwriting unrelated work.
