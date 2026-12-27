import "server-only";
import { randomUUID } from "node:crypto";
import { accessState, putMedia } from "@pod/server/store";
import { DomainError, rows } from "@pod/server/domain";
import type { Row } from "@pod/server/seed";
import sharp from "sharp";
function mimeOf(b: Buffer) {
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (b.toString("ascii", 0, 3) === "GIF") return "image/gif";
  if (b.toString("ascii", 0, 4) === "wOFF") return "font/woff";
  if (b.toString("ascii", 0, 4) === "wOF2") return "font/woff2";
  if (b.toString("ascii", 0, 4) === "OTTO") return "font/otf";
  if (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) return "font/ttf";
  return "";
}
async function saveMedia(
  bytes: Buffer,
  mime: string,
  name: string,
  uploadScope: "admin" | "storefront",
  dimensions?: { width?: number; height?: number },
) {
  const key = randomUUID();
  await putMedia(key, mime, bytes);
  await accessState(
    true,
    (s) => {
      rows(s, "media").push({
        id: s.nextId++,
        key,
        mime,
        name,
        upload_scope: uploadScope,
        width: dimensions?.width,
        height: dimensions?.height,
      });
      return true;
    },
    ["media"],
  );
  const url = "/api/customization/media/" + key;
  return { key, url, name, originalUrl: url };
}
export async function uploadMedia(form: FormData | undefined, admin: boolean, effect: boolean) {
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 8 * 1024 * 1024)
    throw new DomainError("请选择不超过 8 MB 的文件");
  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  let mime = mimeOf(bytes);
  if (!mime || (!admin && !mime.startsWith("image/"))) throw new DomainError("不支持此文件类型");
  let dimensions: { width?: number; height?: number } | undefined;
  if (mime.startsWith("image/")) {
    const image = sharp(bytes, {
      limitInputPixels: 40_000_000,
      animated: false,
    });
    dimensions = await image.metadata();
    if (effect) {
      const actions = form!.getAll("actions").map(String);
      if (actions.some((a) => !["grayscale", "mirror", "rotate90"].includes(a)))
        throw new DomainError("此图像效果未配置");
      const original = await saveMedia(
        bytes,
        mime,
        file.name,
        admin ? "admin" : "storefront",
        dimensions,
      );
      for (const a of actions) {
        if (a === "grayscale") image.grayscale();
        if (a === "mirror") image.flop();
        if (a === "rotate90") image.rotate(90);
      }
      bytes = await image.png().toBuffer();
      mime = "image/png";
      dimensions = await sharp(bytes).metadata();
      const result = await saveMedia(
        bytes,
        mime,
        file.name,
        admin ? "admin" : "storefront",
        dimensions,
      );
      return { ...result, originalUrl: original.url };
    }
  }
  return saveMedia(bytes, mime, file.name, admin ? "admin" : "storefront", dimensions);
}

export async function saveArtworkPreviews(p: Row) {
  for (const field of ["preview_image", "thumb_image"]) {
    const value = p[field];
    if (typeof value !== "string" || !value.startsWith("data:")) continue;
    const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([a-zA-Z0-9+/=]+)$/);
    if (!match) throw new DomainError("预览图格式不支持");
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.length > 8 * 1024 * 1024 || mimeOf(bytes) !== match[1])
      throw new DomainError("预览图文件无效或过大");
    const dimensions = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    p[field] = (await saveMedia(bytes, match[1], field + ".png", "admin", dimensions)).url;
  }
}

export function mediaResponse(media: { mime: string; bytes: Uint8Array }) {
  return new Response(new Uint8Array(media.bytes), {
    headers: {
      "Content-Type": media.mime,
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
