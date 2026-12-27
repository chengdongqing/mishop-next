import "server-only";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { mediaType } from "./media-types";

const maxBytes = 5 * 1024 * 1024;
const maxPixels = 4096 * 4096;
const ownerAvatar = /^\/files\/avatar-([1-9]\d*)-([a-f0-9]{32})\.webp$/;
const defaultAvatar = "/avatar.webp";
const validOwner = (id: number) => Number.isSafeInteger(id) && id > 0;
const uploadDir = () => path.join(process.cwd(), "public", "uploads");

/** Accept only actual single-frame raster input, and strip all metadata by
 * encoding a bounded new WebP; never retain a filename or original bytes. */
export async function normalizeAvatar(file: File): Promise<Buffer> {
  if (!(file instanceof File) || file.size <= 0 || file.size > maxBytes)
    throw Error("avatar_invalid_image");
  const format = mediaType(file.type, "image");
  if (!format || !["jpg", "png", "webp"].includes(format.ext)) throw Error("avatar_invalid_image");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes || !format.signature(bytes))
    throw Error("avatar_invalid_image");
  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: maxPixels });
    const metadata = await image.metadata();
    if (
      metadata.format !== (format.ext === "jpg" ? "jpeg" : format.ext) ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > 4096 ||
      metadata.height > 4096 ||
      metadata.width * metadata.height > maxPixels ||
      (metadata.pages ?? 1) !== 1
    )
      throw Error("avatar_invalid_image");
    const output = await image
      .rotate()
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (!output.length || output.length > maxBytes) throw Error("avatar_invalid_image");
    return output;
  } catch {
    throw Error("avatar_invalid_image");
  }
}

/** Only the authenticated actor is passed by the action. New public avatar
 * names are generated locally, bound to the owner, and exclusively created. */
export async function storeAvatar(owner: number, bytes: Buffer) {
  if (!validOwner(owner)) throw Error("avatar_auth_required");
  const filename = `avatar-${owner}-${randomUUID().replaceAll("-", "")}.webp`;
  const directory = uploadDir();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, filename), bytes, { flag: "wx" });
  return "/files/" + filename;
}

/** Preserve existing unchanged legacy/OAuth URLs, while accepting a changed
 * avatar only when this actor owns a real newly-uploaded file. The original
 * DB null default remains null. Never derive an unlink path from a URL. */
export async function resolveAvatarReference(
  owner: number,
  current: string | null,
  candidate: unknown,
): Promise<{ ok: true; value: string | null } | { ok: false }> {
  if (!validOwner(owner) || typeof candidate !== "string") return { ok: false };
  if (candidate === (current ?? defaultAvatar)) return { ok: true, value: current };
  const match = ownerAvatar.exec(candidate);
  if (!match || match[1] !== String(owner)) return { ok: false };
  try {
    const info = await lstat(path.join(uploadDir(), candidate.slice("/files/".length)));
    if (!info.isFile() || info.size <= 0 || info.size > maxBytes) return { ok: false };
    return { ok: true, value: candidate };
  } catch {
    return { ok: false };
  }
}
