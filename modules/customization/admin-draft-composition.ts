import type { ArtworkDetail, CampaignDetail } from "@pod/contracts/api/v1";
import type { ProductCustomizationDraft } from "./product-binding-model";
import type { NativeProductPresentation, PresentationSku } from "./product-presentation-model";
import { nativeMockupsForSku } from "./native-mockup";

/** Private, read-only design composition for the merchant's currently selected
 * draft, including unsaved associations. Never creates a commerce record. */
export function draftCompositionChoices(
  ids: readonly number[],
  presentation: NativeProductPresentation,
  skuId: number | undefined,
) {
  const rule = presentation.skuRules.find((r) => r.skuId === skuId);
  if (!rule)
    return ids.map((artworkId) => ({ artworkId, templateId: undefined as number | undefined }));
  return rule.designs.filter((d) => ids.includes(d.artworkId));
}
export function draftCompositionMockups(
  presentation: NativeProductPresentation,
  skuId: number | undefined,
  artworkIds: readonly number[],
) {
  const filtered =
    skuId === undefined
      ? presentation.mockups.filter((c) => !c.skuIds.length)
      : nativeMockupsForSku(presentation.mockups, skuId);
  // Never show a print layer without its actual native artwork SVG source.
  return filtered
    .map((c) => ({
      ...c,
      layers: c.layers.filter((l) => l.type === "image" || artworkIds.includes(l.artworkId)),
    }))
    .filter((c) => c.layers.some((l) => l.type !== "image"));
}
export function buildAdminDraftCampaign(
  product: ProductCustomizationDraft["product"],
  sku: PresentationSku | undefined,
  designs: ArtworkDetail[],
  choices: readonly { artworkId: number; templateId?: number }[],
): CampaignDetail {
  const selected = choices.map((choice) => {
    const a = designs.find((d) => d.id === choice.artworkId);
    if (!a) throw Error("Draft design unavailable");
    if (choice.templateId === undefined) return a;
    const included = (rows: ArtworkDetail["document"]["templates"]) =>
      rows.filter((t) => Number(t.tid ?? t.id) === choice.templateId);
    const templates = included(a.document.simpleTemplates ?? a.document.templates),
      simpleTemplates = a.document.simpleTemplates && templates;
    if (!templates.length) throw Error("Draft SKU template unavailable");
    return {
      ...a,
      document: { ...a.document, templates, ...(simpleTemplates && { simpleTemplates }) },
    };
  });
  const productImage = sku?.imageUrl || product.imageUrl || "";
  // Existing native form operates on one in-memory host product. SKU selection
  // is external to this preview and already applied to exact design/template.
  return {
    id: product.id,
    name: product.name,
    createdAt: null,
    updatedAt: null,
    published: false,
    publicationCurrent: false,
    artworkNames: selected.map((a) => a.name),
    primaryProductId: product.id,
    settings: { previewButtonEnabled: false, thumbnailPreviewEnabled: false, openByDrawer: false },
    products: [
      {
        productId: product.id,
        product: {
          id: product.id,
          name: product.name,
          createdAt: null,
          updatedAt: null,
          imageUrl: productImage,
          galleryUrls: productImage ? [productImage] : [],
          price: sku?.price ?? product.price ?? "0",
          stock: sku?.stock ?? 0,
          enabled: product.enabled,
          description: "",
          variantDimensions: [],
          optionGroups: [],
          variants: [],
        },
        mockups: [],
        printAreas: selected.map((a, i) => ({
          id: a.id,
          artworkId: a.id,
          artworkName: a.name,
          width: a.width,
          height: a.height,
          sort: i + 1,
          artwork: a,
        })),
      },
    ],
  };
}
