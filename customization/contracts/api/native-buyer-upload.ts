import { z } from "zod";

export const uploadIdSchema = z.string().regex(/^[a-f0-9]{32}$/);
export const shaSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const buyerUploadScopeSchema = z
  .object({
    productId: z.number().int().positive().safe(),
    skuId: z.number().int().positive().safe(),
    designRevision: shaSchema,
    artworkId: z.number().int().positive().safe(),
    templateId: z.number().int().positive().safe(),
    layerId: z.number().int().positive().safe(),
  })
  .strict();
export const buyerUploadDescriptorSchema = buyerUploadScopeSchema
  .extend({
    uploadId: uploadIdSchema,
    originalSha256: shaSchema,
    printSha256: shaSchema,
    width: z.number().int().positive().max(10000),
    height: z.number().int().positive().max(10000),
  })
  .strict();
export type BuyerUploadDescriptor = z.infer<typeof buyerUploadDescriptorSchema>;
export type BuyerUploadScope = z.infer<typeof buyerUploadScopeSchema>;

/** Only the buyer image modes supported by the authenticated host and immutable print path. */
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const flag = (value: unknown) => value === true || value === 1 || value === "1" || value === "true";
export function isNativeBuyerUploadLayer(raw: unknown): boolean {
  const layer = record(raw),
    p = record(layer.property),
    config = record(p.imageUpload);
  const effects = record(config.imageEffectSet);
  return (
    layer.type === "image" &&
    Number(record(p.individuation_image).option) === 3 &&
    [1, 2].includes(Number(config.type)) &&
    !flag(config.useCutOut) &&
    !flag(record(config.customShape).enabled) &&
    !(Array.isArray(effects.imageEffects) && effects.imageEffects.length) &&
    !(Array.isArray(effects.imageEffectList) && effects.imageEffectList.length)
  );
}
export const nativeUploadIdValid = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
export type NativeUploadCrop = { left: number; top: number; width: number; height: number };

/** Map the cropper's displayed rectangle to the original pixels without
 * letting independent display rounding alter the configured aspect ratio. */
export function nativeCropPixels(
  crop: { x: number; y: number; width: number; height: number },
  display: { width: number; height: number },
  original: { width: number; height: number },
  aspect: number,
): NativeUploadCrop {
  if (
    ![display.width, display.height, original.width, original.height, aspect].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  )
    throw Error("Invalid crop geometry");
  const scaleX = original.width / display.width;
  const scaleY = original.height / display.height;
  const left = Math.max(0, Math.round(crop.x * scaleX));
  const top = Math.max(0, Math.round(crop.y * scaleY));
  const availableWidth = Math.min(original.width - left, Math.round(crop.width * scaleX));
  const availableHeight = Math.min(original.height - top, Math.round(crop.height * scaleY));
  if (availableWidth <= 0 || availableHeight <= 0) throw Error("Invalid crop rectangle");
  const width = Math.min(availableWidth, Math.round(availableHeight * aspect));
  const height = Math.min(availableHeight, Math.round(width / aspect));
  if (width <= 0 || height <= 0) throw Error("Invalid crop rectangle");
  return {
    left: left + Math.floor((availableWidth - width) / 2),
    top: top + Math.floor((availableHeight - height) / 2),
    width,
    height,
  };
}
