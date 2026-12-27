import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";

import { reviewPhotoLimits } from "./rules";
const maxSaved = 1024 * 1024;
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const photoIdPattern = /^([1-9]\d{0,15})-([a-f0-9]{32})-([a-f0-9]{64})$/;
const fileKeyPattern = /^[a-f0-9]{32}-[a-f0-9]{64}$/;
const mediaDirectory = () => {
  const root = path.resolve(
    // Customer media is runtime data, outside the build artifact.
    /* turbopackIgnore: true */ process.env.MISHOP_MEDIA_ROOT ||
      path.join(process.cwd(), ".mishop-media"),
  );
  const relative = path.relative(path.join(process.cwd(), "public"), root);
  if (
    !relative ||
    (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))
  )
    throw Error("Private media root must be outside the public directory");
  return path.join(root, "review-photos");
};
const filePath = (key: string) => {
  if (!fileKeyPattern.test(key)) throw Error("Invalid review file key");
  return path.join(mediaDirectory(), key + ".webp");
};
export const reviewPhotoUrl = (reviewId: number, key: string) =>
  `/api/reviews/photos/${reviewId}-${key}`;

export function reviewPhotoFiles(form?: FormData): File[] {
  if (form === undefined) return [];
  if (!(form instanceof FormData) || [...form.keys()].some((key) => key !== "photo"))
    throw Error("review_photo_invalid");
  const files = form.getAll("photo");
  if (
    files.length > reviewPhotoLimits.count ||
    files.some(
      (file) => !(file instanceof File) || !file.size || file.size > reviewPhotoLimits.fileBytes,
    )
  )
    throw Error("review_photo_limit");
  const valid = files as File[];
  if (valid.reduce((size, file) => size + file.size, 0) > reviewPhotoLimits.totalBytes)
    throw Error("review_photo_limit");
  return valid;
}

/** Decode actual pixels, resize and strip metadata. Animated WebP is displayed
 * as its first frame, matching the rest of the image upload experience. */
export async function normalizeReviewPhoto(file: File) {
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 20_000_000,
      failOn: "error",
      page: 0,
      pages: 1,
    });
    const meta = await input.metadata();
    if (!meta.width || !meta.height || !["png", "jpeg", "webp"].includes(meta.format ?? ""))
      throw Error("invalid format");
    let bytes = await input
      .clone()
      .rotate()
      .resize(1600, 1600, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
    if (bytes.length > maxSaved)
      bytes = await input
        .rotate()
        .resize(1200, 1200, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 72 })
        .toBuffer();
    if (!bytes.length || bytes.length > maxSaved) throw Error("image too large");
    return { id: randomBytes(16).toString("hex"), bytes, sha256: digest(bytes) };
  } catch {
    throw Error("review_photo_invalid");
  }
}

type ReviewPhoto = Awaited<ReturnType<typeof normalizeReviewPhoto>>;
export async function discardReviewPhotos(keys: readonly string[]) {
  for (const key of keys) if (fileKeyPattern.test(key)) await unlink(filePath(key)).catch(() => {});
}

/** Files are private until the generated addresses are committed to the
 * review row. A failed write removes only the files made by that attempt. */
export async function storeReviewPhotos(reviewId: number, photos: ReviewPhoto[]) {
  if (!Number.isSafeInteger(reviewId) || reviewId < 1) throw Error("Invalid review id");
  const written: string[] = [];
  if (photos.length) await mkdir(mediaDirectory(), { recursive: true, mode: 0o700 });
  try {
    for (const photo of photos) {
      const key = photo.id + "-" + photo.sha256;
      if (
        !photo.bytes.length ||
        photo.bytes.length > maxSaved ||
        digest(photo.bytes) !== photo.sha256
      )
        throw Error("Invalid review photo");
      const handle = await open(filePath(key), "wx", 0o600);
      written.push(key);
      try {
        await handle.writeFile(photo.bytes);
      } finally {
        await handle.close();
      }
    }
    return { keys: written, urls: written.map((key) => reviewPhotoUrl(reviewId, key)) };
  } catch (error) {
    await discardReviewPhotos(written);
    throw error;
  }
}

/** Public reads require a visible review on an enabled product; only the
 * author or staff with moderation permission can see hidden review photos. */
export async function readReviewPhoto(id: string, userId: number | undefined) {
  const match = photoIdPattern.exec(id);
  if (!match) return null;
  const reviewId = Number(match[1]),
    key = match[2] + "-" + match[3];
  if (!Number.isSafeInteger(reviewId)) return null;
  const viewer = userId ?? 0;
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    "SELECT r.photo_urls AS urls FROM product_reviews r LEFT JOIN products p ON p.id=r.product_id LEFT JOIN admin_readers a ON a.user_id=? WHERE r.id=? AND ((r.visible=1 AND p.enabled=1) OR r.user_id=? OR a.can_manage_reviews=1) LIMIT 1",
    [viewer, reviewId, viewer],
  );
  try {
    const raw = rows[0]?.urls;
    const urls = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(urls) || !urls.includes(reviewPhotoUrl(reviewId, key))) return null;
    const handle = await open(filePath(key), constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const info = await handle.stat();
      if (!info.isFile() || !info.size || info.size > maxSaved) return null;
      const bytes = await handle.readFile();
      return bytes.length <= maxSaved && digest(bytes) === match[3] ? bytes : null;
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}
