import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const MAX_FILE = 20 * 1024 * 1024;
const MAX_TOTAL = 100 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
type Format = "png" | "jpg" | "webp";
type Raster = { format: Format; width: number; height: number };
interface PlannedFile {
  hash: string;
  bytes: Buffer;
  format: Format;
}
export interface PodAssetPlan {
  readonly assets: Record<string, string>;
  readonly files: ReadonlyArray<PlannedFile>;
  readonly totalBytes: number;
}

function invalid(): never {
  throw new Error("仅允许有效静态 PNG/JPEG/WebP 图片（最大 4,000 万像素）");
}
function raster(format: Format, width: number, height: number): Raster {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width * height > MAX_PIXELS
  )
    invalid();
  return { format, width, height };
}
/** Bounded header/chunk validation. Not a production image decoder. Images
 * remain preview-only even if local byte identity and dimensions are known. */
export function inspectPodRaster(bytes: Buffer): Raster {
  if (
    bytes.length >= 45 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    if (bytes.readUInt32BE(8) !== 13 || bytes.toString("ascii", 12, 16) !== "IHDR") invalid();
    let pos = 8,
      seenData = false,
      seenEnd = false,
      count = 0;
    while (pos + 12 <= bytes.length) {
      if (++count > 100_000) invalid();
      const length = bytes.readUInt32BE(pos);
      if (length > bytes.length - pos - 12) invalid();
      const kind = bytes.toString("ascii", pos + 4, pos + 8);
      if (kind === "acTL" || kind === "fcTL" || kind === "fdAT") invalid();
      if (kind === "IDAT") seenData = true;
      pos += length + 12;
      if (kind === "IEND") {
        seenEnd = length === 0;
        break;
      }
    }
    if (!seenData || !seenEnd || pos !== bytes.length) invalid();
    return raster("png", bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  ) {
    let pos = 2;
    const sof = new Set([
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
    ]);
    while (pos + 4 <= bytes.length) {
      if (bytes[pos++] !== 0xff) invalid();
      while (bytes[pos] === 0xff) pos++;
      const marker = bytes[pos++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (pos + 2 > bytes.length) invalid();
      const length = bytes.readUInt16BE(pos);
      if (length < 2 || pos + length > bytes.length) invalid();
      if (sof.has(marker)) {
        if (length < 8) invalid();
        return raster("jpg", bytes.readUInt16BE(pos + 5), bytes.readUInt16BE(pos + 3));
      }
      pos += length;
    }
    invalid();
  }
  if (
    bytes.length >= 20 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    if (bytes.readUInt32LE(4) + 8 !== bytes.length) invalid();
    let pos = 12,
      dimensions: Raster | undefined,
      actualImage = false;
    while (pos + 8 <= bytes.length) {
      const kind = bytes.toString("ascii", pos, pos + 4),
        length = bytes.readUInt32LE(pos + 4),
        start = pos + 8;
      if (length > bytes.length - start) invalid();
      if (kind === "ANIM" || kind === "ANMF") invalid();
      if (kind === "VP8X") {
        if (length !== 10 || bytes[start] & 0x02) invalid();
        dimensions = raster(
          "webp",
          bytes.readUIntLE(start + 4, 3) + 1,
          bytes.readUIntLE(start + 7, 3) + 1,
        );
      } else if (kind === "VP8 ") {
        if (
          length < 10 ||
          !bytes.subarray(start + 3, start + 6).equals(Buffer.from([0x9d, 1, 0x2a]))
        )
          invalid();
        const actual = raster(
          "webp",
          bytes.readUInt16LE(start + 6) & 0x3fff,
          bytes.readUInt16LE(start + 8) & 0x3fff,
        );
        if (
          dimensions &&
          (dimensions.width !== actual.width || dimensions.height !== actual.height)
        )
          invalid();
        dimensions = actual;
        actualImage = true;
      } else if (kind === "VP8L") {
        if (length < 5 || bytes[start] !== 0x2f) invalid();
        const packed = bytes.readUInt32LE(start + 1);
        const actual = raster("webp", (packed & 0x3fff) + 1, ((packed >>> 14) & 0x3fff) + 1);
        if (
          dimensions &&
          (dimensions.width !== actual.width || dimensions.height !== actual.height)
        )
          invalid();
        dimensions = actual;
        actualImage = true;
      }
      pos = start + length + (length % 2);
    }
    if (pos !== bytes.length || !dimensions || !actualImage) invalid();
    return dimensions;
  }
  return invalid();
}

function contained(root: string, path: string) {
  const child = relative(root, path);
  return child !== "" && !isAbsolute(child) && child !== ".." && !child.startsWith(".." + sep);
}
async function readBounded(path: string) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_FILE)
      throw new Error("授权图片不是有效文件或超过 20MB");
    const data = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < data.length) {
      const next = await handle.read(data, offset, data.length - offset, offset);
      if (!next.bytesRead) break;
      offset += next.bytesRead;
    }
    if (offset !== stat.size) throw new Error("授权图片在读取时发生变化");
    return data.subarray(0, offset);
  } finally {
    await handle.close();
  }
}

/** Only explicitly named local files under a designated asset root are read;
 * source URL strings are lookup keys, never fetched. No writes on plan. */
export async function planPodAssetImport(
  manifest: unknown,
  assetRoot: string,
): Promise<PodAssetPlan> {
  if (!isAbsolute(assetRoot)) throw new Error("授权资源根目录必须为绝对路径");
  const root = await realpath(assetRoot);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    throw new Error("资源清单必须是源地址到本地相对文件的 JSON 对象");
  const entries = Object.entries(manifest);
  if (!entries.length || entries.length > 100)
    throw new Error("资源清单只能包含 1–100 个明确授权文件");
  const files = new Map<string, PlannedFile>();
  const assets: Record<string, string> = {};
  let totalBytes = 0;
  for (const [source, value] of entries) {
    if (
      !source ||
      source.length > 2048 ||
      Array.from(source).some((c) => {
        const n = c.charCodeAt(0);
        return n < 32 || n === 127;
      }) ||
      ["__proto__", "constructor", "prototype"].includes(source)
    )
      throw new Error("资源来源键无效");
    if (
      typeof value !== "string" ||
      !value ||
      value.length > 2048 ||
      isAbsolute(value) ||
      value.includes("\\") ||
      Array.from(value).some((c) => {
        const n = c.charCodeAt(0);
        return n < 32 || n === 127;
      })
    )
      throw new Error("授权资源必须指向根目录中的相对文件");
    const candidate = resolve(root, value);
    if (!contained(root, candidate)) throw new Error("授权资源路径超出指定根目录");
    const actual = await realpath(candidate);
    if (!contained(root, actual)) throw new Error("授权资源符号链接超出指定根目录");
    const bytes = await readBounded(actual);
    totalBytes += bytes.length;
    if (totalBytes > MAX_TOTAL) throw new Error("授权资源总大小超过 100MB");
    const format = inspectPodRaster(bytes).format;
    const hash = createHash("sha256").update(bytes).digest("hex");
    const name = hash + "." + format;
    files.set(name, { hash, bytes, format });
    assets[source] = "/pod-plugin-assets/" + name;
  }
  return { assets, files: [...files.values()], totalBytes };
}

/** Explicit application only; content-addressed files are immutable. Existing
 * identical bytes are reused, altered files and symlinks are never overwritten. */
export async function applyPodAssetImport(
  plan: PodAssetPlan,
  publicRoot: string,
): Promise<{ created: number; reused: number }> {
  if (!isAbsolute(publicRoot)) throw new Error("商城 public 目录必须为绝对路径");
  const root = await realpath(publicRoot),
    target = join(root, "pod-plugin-assets");
  try {
    await mkdir(target, { mode: 0o755 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const stat = await lstat(target);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (await realpath(target)) !== target)
    throw new Error("商城本地资源目录不可使用符号链接");
  let created = 0,
    reused = 0;
  for (const file of plan.files) {
    const verifiedHash = createHash("sha256").update(file.bytes).digest("hex");
    if (verifiedHash !== file.hash || inspectPodRaster(file.bytes).format !== file.format)
      throw new Error("授权资源计划发生变化，请重新预检");
    const destination = join(target, verifiedHash + "." + file.format);
    try {
      await writeFile(destination, file.bytes, { flag: "wx", mode: 0o644 });
      created++;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const original = await readBounded(destination);
      if (createHash("sha256").update(original).digest("hex") !== verifiedHash)
        throw new Error("本地内容地址文件已被修改，拒绝覆盖");
      reused++;
    }
  }
  return { created, reused };
}
