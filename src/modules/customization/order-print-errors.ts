import type { AdminKey } from "@/i18n/admin/messages";

const labels = {
  permission: "order.printError.permission",
  request: "order.printError.request",
  busy: "order.printError.busy",
  receipt: "order.printError.receipt",
  order_state: "order.printError.orderState",
  snapshot: "order.printError.snapshot",
  renderer_config: "order.printError.rendererConfig",
  renderer_launch: "order.printError.rendererLaunch",
  renderer_response: "order.printError.rendererResponse",
  renderer_route: "order.printError.rendererRoute",
  renderer_ready: "order.printError.rendererReady",
  renderer_font: "order.printError.rendererFont",
  renderer_membership: "order.printError.rendererMembership",
  renderer_text_bounds: "order.printError.rendererTextBounds",
  renderer_image: "order.printError.rendererImage",
  renderer_canvas: "order.printError.rendererCanvas",
  renderer_external: "order.printError.rendererExternal",
  output_dimensions: "order.printError.outputDimensions",
  asset: "order.printError.asset",
  image_transform: "order.printError.imageTransform",
  nested_groups: "order.printError.nestedGroups",
  layer_geometry: "order.printError.layerGeometry",
  image_aspect: "order.printError.imageAspect",
  clipart_dimensions: "order.printError.clipartDimensions",
  text_effects: "order.printError.textEffects",
  text_glyph_profile: "order.printError.textGlyph",
  text_blank: "order.printError.textBlank",
  font_glyph: "order.printError.textGlyph",
  font_ambiguous: "order.printError.textGlyph",
  print_region: "order.printProfileMissing",
  print_aspect: "order.printError.imageAspect",
  source_resolution: "order.printQualityReview",
  unsupported_design: "order.printError.unsupportedDesign",
  unknown: "order.printFilesUnavailable",
} as const satisfies Record<string, AdminKey>;

export type PrintFailure = keyof typeof labels;
export function isPrintFailure(code: string): code is PrintFailure {
  return Object.hasOwn(labels, code);
}

export function printFailureMessage(code: string | null | undefined, t: (key: AdminKey) => string) {
  if (code && Object.hasOwn(labels, code)) return t(labels[code as PrintFailure]);
  if (code && /^(asset_|buyer_upload_|font_asset|raster_asset)/.test(code)) return t(labels.asset);
  if (code && code !== "unknown" && code !== "render_or_validation_failed")
    return t(labels.unsupported_design);
  return t(labels.unknown);
}
