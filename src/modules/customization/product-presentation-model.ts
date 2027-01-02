import { validateNativeMockups, type NativeMockupComposition } from "./native-mockup";
import { z } from "zod";
import { selectSkuPhysicalRegions, exceedsPrintPixelBudget } from "./product-print-regions";
import { catalogMockupImages } from "./catalog-mockup-images";
import {
  orderedGallery,
  validatedGalleryOrder,
  validatedHiddenCatalogImages,
} from "./presentation-gallery-order";
const id = z.number().int().positive().safe();
export const nativePresentationSchema = z
  .object({
    version: z.literal(1),
    configurationName: z.string().trim().min(1).max(200).optional(),
    display: z
      .object({
        formMode: z.enum(["inline", "drawer"]),
        previewButton: z.boolean(),
        mobilePreview: z.boolean(),
        previewQuality: z.number().min(0.3).max(1).default(0.8),
      })
      .strict()
      .default({
        formMode: "inline",
        previewButton: false,
        mobilePreview: false,
        previewQuality: 0.8,
      }),
    mockups: z
      .custom<NativeMockupComposition[]>((raw) => Array.isArray(raw) && raw.length <= 30)
      .default([]),
    galleryOrder: z.array(z.string().min(1).max(2048)).max(1000).optional(),
    hiddenCatalogImages: z.array(z.string().min(1).max(2048)).max(1000).optional(),
    regions: z
      .array(
        z
          .object({
            artworkId: id,
            skuId: id.optional(),
            widthMm: z.number().positive(),
            heightMm: z.number().positive(),
            dpi: z.number().int().min(300).max(600),
          })
          .strict(),
      )
      .max(1000),
    skuRules: z
      .array(
        z
          .object({
            skuId: id,
            designs: z
              .array(z.object({ artworkId: id, templateId: id.optional() }).strict())
              .min(1)
              .max(50),
          })
          .strict(),
      )
      .max(250),
  })
  .strict()
  .superRefine((value, ctx) => {
    const unique = <T>(ids: T[]) => new Set(ids).size === ids.length;
    const uniqueRegions = unique(value.regions.map((r) => (r.skuId ?? 0) + ":" + r.artworkId));
    if (
      !uniqueRegions ||
      !unique(value.skuRules.map((x) => x.skuId)) ||
      value.skuRules.some((r) => !unique(r.designs.map((x) => x.artworkId)))
    )
      ctx.addIssue({ code: "custom", message: "Duplicate print region, SKU or mapped design" });
    if (!uniqueRegions) return;
    const artIds = [...new Set(value.regions.map((r) => r.artworkId))];
    const knownSkus = [
      ...new Set([
        ...value.regions.flatMap((r) => (r.skuId === undefined ? [] : [r.skuId])),
        ...value.skuRules.map((r) => r.skuId),
      ]),
    ];
    const shared = selectSkuPhysicalRegions(value.regions, artIds);
    const exceeds =
      value.regions.some((r) => exceedsPrintPixelBudget([r])) ||
      exceedsPrintPixelBudget(shared) ||
      knownSkus.some((skuId) => {
        const rule = value.skuRules.find((r) => r.skuId === skuId);
        const ids = rule?.designs.map((d) => d.artworkId) ?? artIds;
        return exceedsPrintPixelBudget(selectSkuPhysicalRegions(value.regions, ids, skuId));
      });
    if (exceeds) ctx.addIssue({ code: "custom", message: "Print resolution exceeds safe bounds" });
  });
export type NativeProductPresentation = z.infer<typeof nativePresentationSchema>;
export const emptyPresentation = (): NativeProductPresentation => ({
  version: 1,
  regions: [],
  skuRules: [],
  mockups: [],
  display: { formMode: "inline", previewButton: false, mobilePreview: false, previewQuality: 0.8 },
});
export const isEmptyPresentation = (p: NativeProductPresentation) =>
  !p.configurationName &&
  !p.hiddenCatalogImages?.length &&
  p.regions.length === 0 &&
  p.skuRules.length === 0 &&
  p.mockups.length === 0 &&
  p.display.formMode === "inline" &&
  !p.display.previewButton &&
  !p.display.mobilePreview &&
  p.display.previewQuality === 0.8;
export type PresentationArtwork = {
  id: number;
  name: string;
  previewUrl?: string;
  width: number;
  height: number;
  templates: { id: number; name: string }[];
};
export type PresentationSku = {
  id: number;
  name: string;
  price?: string;
  imageUrl?: string;
  stock?: number;
  /** Host variant identity version, not a merchant draft field. */
  attributeRevision?: number;
  attributes?: { name: string; value: string }[];
  galleryUrls?: string[];
};
/** Compare chosen real physical dimensions to the artwork aspect ratio. */
export function printRegionMatchesArtwork(
  region: NativeProductPresentation["regions"][number],
  artwork: PresentationArtwork | undefined,
) {
  if (
    !artwork ||
    !Number.isFinite(artwork.width) ||
    !Number.isFinite(artwork.height) ||
    artwork.width <= 0 ||
    artwork.height <= 0
  )
    return false;
  const w = Math.round((region.widthMm / 25.4) * region.dpi);
  const h = Math.round((region.heightMm / 25.4) * region.dpi);
  return (
    Number.isFinite(w) &&
    Number.isFinite(h) &&
    w > 0 &&
    h > 0 &&
    Math.abs(w - (h * artwork.width) / artwork.height) <=
      Math.max(1, artwork.width / artwork.height)
  );
}
/** Publishing must cover actual sellable variants. Drafts may be incomplete. */
export function publicationIssues(
  presentation: NativeProductPresentation,
  artworkIds: readonly number[],
  skus: readonly PresentationSku[],
) {
  if (!artworkIds.length) return ["请选择有效设计"];
  if (!skus.length) return ["商品没有规格，请先设置商品规格"];
  const issues: string[] = [];
  const hasMapping = presentation.skuRules.some(
    (rule) =>
      skus.some((sku) => sku.id === rule.skuId) &&
      rule.designs.length &&
      rule.designs.every((d) => artworkIds.includes(d.artworkId)),
  );
  if (!hasMapping) issues.push("请先绑定设计和商品规格");
  for (const sku of skus) {
    const ids =
      presentation.skuRules
        .find((rule) => rule.skuId === sku.id)
        ?.designs.map((d) => d.artworkId) ?? artworkIds;
    const regions = selectSkuPhysicalRegions(presentation.regions, ids, sku.id);
    const missing = ids.find((id) => !regions.some((r) => r.artworkId === id));
    if (missing !== undefined) {
      issues.push(`请先设置打印尺寸（规格 ${sku.id}，设计 ${missing}）`);
      break;
    }
  }
  return issues;
}
export function defaultPrintDimensions(
  artwork: Pick<PresentationArtwork, "width" | "height">,
  dpi = 300,
) {
  if (!(
    artwork.width > 0 &&
    artwork.height > 0 &&
    Number.isFinite(artwork.width) &&
    Number.isFinite(artwork.height) &&
    dpi >= 300 &&
    dpi <= 600
  ))
    return null;
  const scale = Math.min(
    1,
    12000 / Math.max(artwork.width, artwork.height),
    Math.sqrt(40_000_000 / (artwork.width * artwork.height)),
  );
  return {
    widthMm: Number(((artwork.width * scale * 25.4) / dpi).toFixed(6)),
    heightMm: Number(((artwork.height * scale * 25.4) / dpi).toFixed(6)),
  };
}
export function validatePresentation(
  raw: unknown,
  artworks: PresentationArtwork[],
  skus: PresentationSku[],
  productImage?: string,
) {
  const presentation = nativePresentationSchema.parse(raw);
  const byId = new Map(artworks.map((a) => [a.id, a]));
  if (
    presentation.regions.some((r) => {
      // Physical print must preserve native artwork aspect ratio to one output pixel.
      if (!printRegionMatchesArtwork(r, byId.get(r.artworkId))) return true;
      if (r.skuId === undefined) return false;
      const rule = presentation.skuRules.find((candidate) => candidate.skuId === r.skuId);
      return (
        !skus.some((sku) => sku.id === r.skuId) ||
        Boolean(rule && !rule.designs.some((d) => d.artworkId === r.artworkId))
      );
    })
  )
    throw Error("Print region must match a bound artwork aspect ratio and actual SKU mapping");
  if (
    presentation.skuRules.some(
      (r) =>
        !skus.some((s) => s.id === r.skuId) ||
        r.designs.some((d) => {
          const a = byId.get(d.artworkId);
          return (
            !a || (d.templateId !== undefined && !a.templates.some((t) => t.id === d.templateId))
          );
        }),
    )
  )
    throw Error("SKU mapping must reference host SKU and bound design/template");
  for (const sku of skus) {
    const rules = presentation.skuRules.find((r) => r.skuId === sku.id);
    const ids = rules?.designs.map((d) => d.artworkId) ?? artworks.map((a) => a.id);
    if (exceedsPrintPixelBudget(selectSkuPhysicalRegions(presentation.regions, ids, sku.id)))
      throw Error("Print resolution exceeds safe bounds for a store variant");
  }
  // Draft image references are further checked against real admin-upload provenance,
  // MIME and hash by the server transaction; structural validation is not authorization.
  const mockups = validateNativeMockups(presentation.mockups, {
    artworkIds: new Set(artworks.map((a) => a.id)),
    skuIds: new Set(skus.map((s) => s.id)),
    imageUrls: new Set(
      presentation.mockups.flatMap((c) => {
        const urls = [
          c?.imageUrl,
          ...(Array.isArray(c?.layers)
            ? c.layers.flatMap((l) => (l?.type === "image" ? [l.imageUrl] : []))
            : []),
        ];
        return urls.filter(
          (url): url is string =>
            typeof url === "string" &&
            /^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(url),
        );
      }),
    ),
  });
  for (const mockup of mockups)
    for (const sku of skus.filter((s) => !mockup.skuIds.length || mockup.skuIds.includes(s.id))) {
      const rule = presentation.skuRules.find((r) => r.skuId === sku.id);
      if (
        rule &&
        mockup.layers.some(
          (l) => l.type !== "image" && !rule.designs.some((d) => d.artworkId === l.artworkId),
        )
      )
        throw Error("Mockup includes an artwork not available for its SKU");
    }
  if ((presentation.display.previewButton || presentation.display.mobilePreview) && !mockups.length)
    throw Error("Preview button requires a mockup");
  const catalog = catalogMockupImages(productImage, skus);
  const hiddenCatalogImages = validatedHiddenCatalogImages(
    presentation.hiddenCatalogImages,
    catalog.map((c) => c.url),
  );
  const hidden = new Set(hiddenCatalogImages);
  const galleryOrder = validatedGalleryOrder(presentation.galleryOrder, [
    ...mockups.map((m) => "mockup:" + m.id),
    ...catalog.filter((c) => !hidden.has(c.url)).map((c) => "catalog:" + c.url),
  ]);
  const orderedMockups = orderedGallery(
    mockups.map((m) => ({ key: "mockup:" + m.id, model: m })),
    galleryOrder,
  ).map((m) => m.model);
  const { hiddenCatalogImages: _hidden, ...rest } = presentation;
  return {
    ...rest,
    ...(hiddenCatalogImages ? { hiddenCatalogImages } : {}),
    mockups: orderedMockups,
    ...(galleryOrder ? { galleryOrder } : {}),
  };
}
