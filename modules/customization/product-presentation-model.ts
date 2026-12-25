import { validateNativeMockups, type NativeMockupComposition } from "./native-mockup";
import { z } from "zod";
const id = z.number().int().positive().safe();
export const nativePresentationSchema = z
  .object({
    version: z.literal(1),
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
    regions: z
      .array(
        z
          .object({
            artworkId: id,
            widthMm: z.number().positive().max(1000),
            heightMm: z.number().positive().max(1000),
            dpi: z.number().int().min(300).max(600),
          })
          .strict(),
      )
      .max(30),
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
    const unique = (ids: number[]) => new Set(ids).size === ids.length;
    if (
      !unique(value.regions.map((x) => x.artworkId)) ||
      !unique(value.skuRules.map((x) => x.skuId)) ||
      value.skuRules.some((r) => !unique(r.designs.map((x) => x.artworkId)))
    )
      ctx.addIssue({ code: "custom", message: "Duplicate print region, SKU or mapped design" });
    const pixels = value.regions.map((r) => [
      Math.round((r.widthMm / 25.4) * r.dpi),
      Math.round((r.heightMm / 25.4) * r.dpi),
    ]);
    if (
      pixels.some(([w, h]) => w < 1 || h < 1 || w > 12000 || h > 12000 || w * h > 40_000_000) ||
      pixels.reduce((n, [w, h]) => n + w * h, 0) > 80_000_000
    )
      ctx.addIssue({ code: "custom", message: "Print resolution exceeds safe bounds" });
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
};
export function validatePresentation(
  raw: unknown,
  artworks: PresentationArtwork[],
  skus: PresentationSku[],
) {
  const presentation = nativePresentationSchema.parse(raw);
  const byId = new Map(artworks.map((a) => [a.id, a]));
  if (
    presentation.regions.some((r) => {
      const a = byId.get(r.artworkId);
      if (!a || a.width <= 0 || a.height <= 0) return true;
      // Physical print must preserve native artwork aspect ratio to one output pixel.
      const w = Math.round((r.widthMm / 25.4) * r.dpi),
        h = Math.round((r.heightMm / 25.4) * r.dpi);
      return Math.abs(w - (h * a.width) / a.height) > Math.max(1, a.width / a.height);
    })
  )
    throw Error("Print region must match a bound artwork aspect ratio");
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
  return { ...presentation, mockups };
}
