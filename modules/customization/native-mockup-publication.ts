import "server-only";
import { createHash } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { getDatabase } from "@/infrastructure/database";
import {
  nativeMockupsForSku,
  nativeMockupImageReferences,
  type NativeMockupComposition,
} from "./native-mockup";

const mediaRef = /^\/api\/customization\/(?:media|v1\/assets)\/([A-Za-z0-9_-]{1,128})$/;
const hex64 = /^[a-f0-9]{64}$/;
const MAX_BYTES = 8 * 1024 * 1024,
  MAX_TOTAL_BYTES = 64 * 1024 * 1024,
  MAX_PIXELS = 40_000_000,
  MAX_TOTAL_PIXELS = 80_000_000;
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
type Query = Pick<PoolConnection, "execute">;
type Mime = "image/png" | "image/jpeg" | "image/webp";
export type NativeMockupAsset = {
  source: string;
  storageKey: string;
  publicKey: string;
  mime: Mime;
  bytes: number;
  sha256: string;
  width: number;
  height: number;
};
function storageKey(source: unknown) {
  const match = typeof source === "string" && mediaRef.exec(source);
  if (!match) throw Error("样机底图必须为管理员上传的本地图片");
  return match[1];
}
function validMime(value: unknown): value is Mime {
  return value === "image/png" || value === "image/jpeg" || value === "image/webp";
}
function mimeOf(bytes: Buffer): Mime | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  return null;
}
function integer(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;
}
function keyFor(source: string, digest: string) {
  return hash(source + "\u0000" + digest);
}
async function loadBytes(db: Query, key: string) {
  // An explicit admin-upload marker is required. Existing buyer upload and
  // historical unmarked media must not be laundered into public mockup assets.
  const [scope] = await db.execute<(RowDataPacket & { upload_scope: string | null })[]>(
    "SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.upload_scope')) AS upload_scope FROM customization_records WHERE collection='media' AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.key'))=? LIMIT 2",
    [key],
  );
  if (scope.length !== 1 || scope[0].upload_scope !== "admin")
    throw Error("样机底图请通过管理员上传入口重新上传");
  const [sizes] = await db.execute<(RowDataPacket & { mime: string; size: number })[]>(
    "SELECT mime,OCTET_LENGTH(bytes) AS size FROM customization_media WHERE media_key=?",
    [key],
  );
  const size = Number(sizes[0]?.size);
  if (sizes.length !== 1 || !integer(size, MAX_BYTES) || !validMime(sizes[0].mime))
    throw Error("样机底图缺失、格式无效或超过8MB");
  const [rows] = await db.execute<(RowDataPacket & { mime: string; bytes: Uint8Array })[]>(
    "SELECT mime,bytes FROM customization_media WHERE media_key=?",
    [key],
  );
  if (rows.length !== 1 || rows[0].mime !== sizes[0].mime || !ArrayBuffer.isView(rows[0].bytes))
    throw Error("样机资源缺失");
  const bytes = Buffer.from(rows[0].bytes),
    mime = mimeOf(bytes);
  if (bytes.length !== size || mime !== rows[0].mime || !mime) throw Error("样机资源内容无效");
  return { bytes, mime };
}
export async function prepareNativeMockupPublication(
  db: Query,
  compositions: readonly NativeMockupComposition[],
) {
  const assets: NativeMockupAsset[] = [];
  const seen = new Map<string, NativeMockupAsset>();
  let totalBytes = 0,
    totalPixels = 0;
  if (compositions.length > 30) throw Error("样机数量超限");
  for (const c of nativeMockupImageReferences(compositions)) {
    const source = c.source,
      key = storageKey(source);
    const old = seen.get(source);
    if (old) {
      if (old.width !== c.width || old.height !== c.height) throw Error("样机底图尺寸与图片不一致");
      continue;
    }
    const { bytes, mime } = await loadBytes(db, key);
    totalBytes += bytes.length;
    if (totalBytes > MAX_TOTAL_BYTES) throw Error("样机底图总大小超限");
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS, animated: false, failOn: "error" });
    const m = await image.metadata();
    const width = m.width,
      height = m.height;
    if (
      !integer(width, 12000) ||
      !integer(height, 12000) ||
      width * height > MAX_PIXELS ||
      width !== c.width ||
      height !== c.height ||
      (m.orientation !== undefined && m.orientation !== 1) ||
      (m.pages ?? 1) !== 1
    )
      throw Error("样机底图尺寸不一致或含未支持的方向/动画");
    // Decode the actual approved raster; a valid header alone is insufficient.
    await image.resize(1, 1, { fit: "fill" }).raw().toBuffer();
    totalPixels += width * height;
    if (totalPixels > MAX_TOTAL_PIXELS) throw Error("样机底图总像素超限");
    if (assets.length >= 300) throw Error("样机资源数量超限");
    const sha256 = hash(bytes);
    const asset = {
      source,
      storageKey: key,
      publicKey: keyFor(source, sha256),
      bytes: bytes.length,
      mime,
      sha256,
      width,
      height,
    };
    assets.push(asset);
    seen.set(source, asset);
  }
  return { assets };
}
export function verifyNativeMockupAssets(
  compositions: readonly NativeMockupComposition[],
  raw: unknown,
): NativeMockupAsset[] {
  if (!Array.isArray(raw) || raw.length > 300 || compositions.length > 30)
    throw Error("invalid mockup manifest");
  const refs = nativeMockupImageReferences(compositions);
  const assets: NativeMockupAsset[] = [];
  const seen = new Set<string>();
  let totalBytes = 0,
    totalPixels = 0;
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw Error("invalid mockup manifest entry");
    const a = entry as Record<string, unknown>;
    if (
      Object.keys(a).sort().join(",") !==
        "bytes,height,mime,publicKey,sha256,source,storageKey,width" ||
      typeof a.source !== "string" ||
      a.storageKey !== storageKey(a.source) ||
      typeof a.sha256 !== "string" ||
      !hex64.test(a.sha256) ||
      a.publicKey !== keyFor(a.source, a.sha256) ||
      !validMime(a.mime) ||
      !integer(a.bytes, MAX_BYTES) ||
      !integer(a.width, 12000) ||
      !integer(a.height, 12000) ||
      a.width * a.height > MAX_PIXELS ||
      seen.has(a.source)
    )
      throw Error("invalid mockup manifest entry");
    if (
      !refs.some((c) => c.source === a.source) ||
      refs.some((c) => c.source === a.source && (c.width !== a.width || c.height !== a.height))
    )
      throw Error("mockup manifest association mismatch");
    seen.add(a.source);
    totalBytes += a.bytes;
    totalPixels += a.width * a.height;
    assets.push(a as NativeMockupAsset);
  }
  if (
    refs.some((c) => !seen.has(c.source)) ||
    totalBytes > MAX_TOTAL_BYTES ||
    totalPixels > MAX_TOTAL_PIXELS
  )
    throw Error("incomplete mockup manifest");
  return assets;
}
export function publicNativeMockups(
  compositions: readonly NativeMockupComposition[],
  raw: unknown,
  productId: number,
  revision: number,
  skuId: number,
) {
  const assets = verifyNativeMockupAssets(compositions, raw);
  if (
    !integer(productId, Number.MAX_SAFE_INTEGER) ||
    !integer(revision, Number.MAX_SAFE_INTEGER) ||
    !integer(skuId, Number.MAX_SAFE_INTEGER)
  )
    throw Error("invalid mockup public IDs");
  const bySource = new Map(assets.map((a) => [a.source, a.publicKey]));
  return nativeMockupsForSku(compositions, skuId).map((c) => ({
    ...c,
    imageUrl: `/api/customization/public-preview/${productId}/${revision}/mockups/${bySource.get(c.imageUrl)}`,
    layers: c.layers.map((l) =>
      l.type === "image"
        ? {
            ...l,
            imageUrl: `/api/customization/public-preview/${productId}/${revision}/mockups/${bySource.get(l.imageUrl)}`,
          }
        : l,
    ),
  }));
}
/** Call only after published current record and exact manifest association have
 * been checked. Re-read bytes and verify content hash on every access. */
export async function serveNativeMockupAsset(
  assets: readonly NativeMockupAsset[],
  key: string,
  db: Query = getDatabase().$client,
) {
  if (!hex64.test(key)) throw Error("invalid mockup key");
  const matches = assets.filter((a) => a.publicKey === key);
  if (matches.length !== 1) throw Error("unapproved mockup image");
  const a = matches[0];
  if (a.storageKey !== storageKey(a.source) || keyFor(a.source, a.sha256) !== key)
    throw Error("invalid mockup binding");
  const loaded = await loadBytes(db, a.storageKey);
  if (loaded.mime !== a.mime || loaded.bytes.length !== a.bytes || hash(loaded.bytes) !== a.sha256)
    throw Error("mockup image changed");
  return loaded;
}
