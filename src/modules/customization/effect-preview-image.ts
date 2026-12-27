import { createHash } from "node:crypto";
import sharp from "sharp";

export const MAX_EFFECT_PREVIEW_INPUT = 2 * 1024 * 1024;
export const MAX_EFFECT_PREVIEW_BYTES = 512 * 1024;
export const MAX_EFFECT_PREVIEW_SIDE = 1024;
export type FrozenEffectPreview = {
  bytes: Buffer;
  sha256: string;
  width: number;
  height: number;
};
export const hashEffectPreview = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

/** Only decoded, single-frame raster images. Re-encode; never store EXIF, client
 * filenames, MIME, URLs, scripts or original user bytes as an effect preview. */
export async function normalizeEffectPreview(bytes: Buffer): Promise<FrozenEffectPreview> {
  if (!bytes.length || bytes.length > MAX_EFFECT_PREVIEW_INPUT)
    throw Error("Invalid effect preview");
  const input = sharp(bytes, { failOn: "error", limitInputPixels: MAX_EFFECT_PREVIEW_SIDE ** 2 });
  const meta = await input.metadata();
  if (
    !["webp", "png", "jpeg"].includes(meta.format ?? "") ||
    !meta.width ||
    !meta.height ||
    meta.width > MAX_EFFECT_PREVIEW_SIDE ||
    meta.height > MAX_EFFECT_PREVIEW_SIDE ||
    (meta.pages ?? 1) !== 1
  )
    throw Error("Invalid effect preview");
  let result = await input
    .clone()
    .rotate()
    .webp({ quality: 76, effort: 3 })
    .toBuffer({ resolveWithObject: true });
  if (result.data.length > MAX_EFFECT_PREVIEW_BYTES)
    result = await input
      .clone()
      .rotate()
      .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 64, effort: 3 })
      .toBuffer({ resolveWithObject: true });
  if (!result.data.length || result.data.length > MAX_EFFECT_PREVIEW_BYTES)
    throw Error("Effect preview exceeds limit");
  return {
    bytes: result.data,
    sha256: hashEffectPreview(result.data),
    width: result.info.width,
    height: result.info.height,
  };
}

export async function readEffectPreviewForm(form: FormData | undefined) {
  if (
    !(form instanceof FormData) ||
    !Array.from(form.keys()).every((k) => k === "effect") ||
    form.getAll("effect").length !== 1
  )
    throw Error("Invalid effect preview");
  const file = form.get("effect");
  if (!(file instanceof File) || !file.size || file.size > MAX_EFFECT_PREVIEW_INPUT)
    throw Error("Invalid effect preview");
  return normalizeEffectPreview(Buffer.from(await file.arrayBuffer()));
}
