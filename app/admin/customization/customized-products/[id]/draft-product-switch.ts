import type { NativeProductPresentation } from "@/modules/customization/product-presentation-model";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";

/** Product identity changes invalidate SKU and physical placement data, not the
 * design association. The caller retains its selected artwork IDs verbatim. */
export function hasProductSpecificDraft(presentation: NativeProductPresentation) {
  return !!(
    presentation.mockups.length ||
    presentation.regions.length ||
    presentation.skuRules.length ||
    presentation.galleryOrder?.length ||
    presentation.hiddenCatalogImages?.length
  );
}
export function retargetDraftPresentation(
  previous: NativeProductPresentation,
): NativeProductPresentation {
  return {
    ...emptyPresentation(),
    ...(previous.configurationName ? { configurationName: previous.configurationName } : {}),
    display: { ...previous.display, previewButton: false, mobilePreview: false },
  };
}
