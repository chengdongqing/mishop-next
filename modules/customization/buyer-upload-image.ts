import { createHash } from "node:crypto";
import sharp from "sharp";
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
export const cropSchema = z
  .object({
    left: z.number().int().nonnegative(),
    top: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  })
  .strict();
export const hashBuyerImage = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const MAX_BYTES = 8 * 1024 * 1024,
  MAX_PIXELS = 20_000_000;
/** Real raster decoding; ignore client MIME, filename, and metadata. Preserve
 * uploaded original bytes separately; output normalized PNG from same original. */
export async function normalizeBuyerUpload(bytes: Buffer, crop?: unknown) {
  if (!bytes.length || bytes.length > MAX_BYTES) throw Error("Image size exceeds limit");
  const input = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS });
  const meta = await input.metadata();
  if (
    !meta.format ||
    !["png", "jpeg", "webp"].includes(meta.format) ||
    !meta.width ||
    !meta.height ||
    (meta.pages ?? 1) !== 1
  )
    throw Error("Unsupported image format");
  const oriented = await input.rotate().png().toBuffer({ resolveWithObject: true });
  if (
    oriented.info.width > 10000 ||
    oriented.info.height > 10000 ||
    oriented.info.width * oriented.info.height > MAX_PIXELS
  )
    throw Error("Image dimensions exceed limit");
  let print = oriented;
  if (crop !== undefined) {
    const c = cropSchema.parse(crop);
    if (c.left + c.width > oriented.info.width || c.top + c.height > oriented.info.height)
      throw Error("Invalid crop rectangle");
    print = await sharp(oriented.data, { limitInputPixels: MAX_PIXELS })
      .extract(c)
      .png()
      .toBuffer({ resolveWithObject: true });
  }
  if (print.data.length > 16 * 1024 * 1024) throw Error("Normalized image exceeds limit");
  return {
    originalWidth: oriented.info.width,
    originalHeight: oriented.info.height,
    originalMime: `image/${meta.format}` as "image/png" | "image/jpeg" | "image/webp",
    originalSha256: hashBuyerImage(bytes),
    printSha256: hashBuyerImage(print.data),
    printBytes: print.data,
    width: print.info.width,
    height: print.info.height,
  };
}
