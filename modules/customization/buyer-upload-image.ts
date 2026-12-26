import { createHash } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
export {
  uploadIdSchema,
  shaSchema,
  buyerUploadScopeSchema,
  buyerUploadDescriptorSchema,
  type BuyerUploadDescriptor,
  type BuyerUploadScope,
} from "@pod/contracts/api/native-buyer-upload";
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
  // Decode the first composited animation frame only (the print artwork is
  // static). Keep the complete original bytes separately for order download.
  const input = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS, page: 0, pages: 1 });
  const meta = await input.metadata().catch((error: unknown) => {
    if (error instanceof Error && error.message.includes("pixel limit"))
      throw Error("Image dimensions exceed limit");
    throw Error("Invalid raster image");
  });
  if (
    !meta.format ||
    !["png", "jpeg", "webp"].includes(meta.format) ||
    !meta.width ||
    !meta.height ||
    ((meta.pages ?? 1) !== 1 && meta.format !== "webp")
  )
    throw Error("Unsupported image format");
  const oriented = await input
    .rotate()
    .png()
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw Error("Invalid raster image");
    });
  if (
    oriented.info.width > 10000 ||
    oriented.info.height > 10000 ||
    oriented.info.width * oriented.info.height > MAX_PIXELS
  )
    throw Error("Image dimensions exceed limit");
  let print = oriented;
  if (crop !== undefined) {
    const parsed = cropSchema.safeParse(crop);
    if (!parsed.success) throw Error("Invalid crop rectangle");
    const c = parsed.data;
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
