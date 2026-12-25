import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import sharp from "sharp";
import type {
  PodRuntimeArtifact,
  RuntimeAsset,
  RuntimeAssetMime,
} from "../../contracts/api/pod-runtime";
import {
  buildRuntimeArtifact,
  MAX_RUNTIME_ASSET_BYTES,
  MAX_RUNTIME_JSON,
  MAX_RUNTIME_TOTAL_BYTES,
  RuntimeArtifactError,
  runtimeAssetExtension,
  validateRuntimeArtifact,
} from "./runtime-artifact.ts";

const DIGEST = /^[a-f0-9]{64}$/;
const FILE = /^([a-f0-9]{64})\.(png|jpg|webp|woff|woff2|ttf|otf)$/;
const MIME_BY_EXT: Record<string, RuntimeAssetMime> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
};
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
function fail(s: string): never {
  throw new RuntimeArtifactError(s);
}
function contains(root: string, file: string) {
  const rel = relative(root, file);
  return !!rel && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}
async function boundedRead(path: string, limit: number) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > limit) fail("本地运行时文件无效或过大");
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!result.bytesRead) break;
      offset += result.bytesRead;
    }
    if (offset !== stat.size) fail("本地文件在读取时发生变化");
    return bytes.subarray(0, offset);
  } finally {
    await file.close();
  }
}
async function trustedRoot(path: string) {
  if (!isAbsolute(path)) fail("运行时资源目录必须为绝对路径");
  const actual = await realpath(path);
  if (!(await lstat(actual)).isDirectory()) fail("运行时资源目录无效");
  return actual;
}
async function containedFile(root: string, path: string) {
  const candidate = resolve(root, path);
  if (!contains(root, candidate)) fail("本地资源路径超出授权目录");
  const actual = await realpath(candidate);
  if (!contains(root, actual)) fail("本地资源符号链接超出授权目录");
  return actual;
}

async function inspectAsset(bytes: Buffer, decode = true): Promise<RuntimeAssetMime> {
  if (bytes.length < 12) fail("资源文件格式无效");
  const signature = bytes.toString("ascii", 0, 4);
  if (signature === "wOFF") return "font/woff";
  if (signature === "wOF2") return "font/woff2";
  if (signature === "OTTO") return "font/otf";
  if (bytes.readUInt32BE(0) === 0x00010000) return "font/ttf";
  // Reject arbitrary SVG/HTML before handing anything to an image decoder.
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const webp = signature === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!png && !jpeg && !webp) fail("仅支持授权 PNG/JPEG/WebP 位图或 WOFF/WOFF2/TTF/OTF 字体文件");
  const image = sharp(bytes, { limitInputPixels: 40_000_000, animated: false });
  const metadata = await image.metadata();
  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width * metadata.height > 40_000_000 ||
    (metadata.pages ?? 1) > 1
  )
    fail("图片尺寸超限或包含动画");
  if (decode) await image.resize({ width: 1, height: 1, fit: "inside" }).png().toBuffer();
  if (png && metadata.format === "png") return "image/png";
  if (jpeg && metadata.format === "jpeg") return "image/jpeg";
  if (webp && metadata.format === "webp") return "image/webp";
  return fail("资源图片声明与内容不一致");
}
export interface RuntimeExportPlan {
  artifact: PodRuntimeArtifact;
  files: ReadonlyArray<{ asset: RuntimeAsset; bytes: Buffer }>;
}
/** Source paths are manifest lookup keys only. Read explicitly supplied
 * operator files under one root; never fetch a URL or access the database. */
export async function planRuntimeExport(
  campaign: unknown,
  podProductId: number,
  manifest: unknown,
  assetRoot: string,
): Promise<RuntimeExportPlan> {
  const root = await trustedRoot(assetRoot);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    fail("必须提供明确授权的本地资源清单");
  const entries = Object.entries(manifest);
  const files = new Map<string, { asset: RuntimeAsset; bytes: Buffer }>();
  const assets: RuntimeAsset[] = [];
  let total = 0;
  if (entries.length > 1500) fail("授权资源数量超限");
  for (const [source, value] of entries) {
    if (
      typeof value !== "string" ||
      !value ||
      isAbsolute(value) ||
      value.includes("\\") ||
      /[\u0000-\u001f]/.test(value)
    )
      fail("授权资源只能是指定目录内的相对文件");
    const path = await containedFile(root, value);
    const bytes = await boundedRead(path, MAX_RUNTIME_ASSET_BYTES);
    total += bytes.length;
    if (total > MAX_RUNTIME_TOTAL_BYTES) fail("授权资源总大小超限");
    const mime = await inspectAsset(bytes),
      sha256 = digest(bytes),
      file = sha256 + "." + runtimeAssetExtension(mime);
    const asset = { source, file, sha256, mime, bytes: bytes.length };
    assets.push(asset);
    files.set(file, { asset, bytes });
  }
  const artifact = buildRuntimeArtifact(campaign, podProductId, assets);
  return { artifact, files: [...files.values()] };
}
async function assetDir(root: string, create = false) {
  const path = join(root, "assets");
  if (create) {
    try {
      await mkdir(path, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  const stat = await lstat(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (await realpath(path)) !== path)
    fail("运行时资源目录不能使用符号链接");
  return path;
}
async function writeImmutable(path: string, bytes: Buffer, limit: number) {
  try {
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    if (!bytes.equals(await boundedRead(path, limit))) fail("内容地址的已有文件发生变化，拒绝覆盖");
  }
}
/** Explicit apply only; caller creates the export directory. */
export async function applyRuntimeExport(plan: RuntimeExportPlan, outputRoot: string) {
  const root = await trustedRoot(outputRoot),
    dir = await assetDir(root, true);
  const artifact = validateRuntimeArtifact(plan.artifact);
  const expected = new Set(artifact.assets.map((asset) => asset.file));
  if (expected.size !== plan.files.length) fail("运行时文件清单不完整");
  for (const { asset, bytes } of plan.files) {
    if (
      !FILE.test(asset.file) ||
      !expected.delete(asset.file) ||
      digest(bytes) !== asset.sha256 ||
      bytes.length !== asset.bytes ||
      (await inspectAsset(bytes)) !== asset.mime
    )
      fail("授权资源计划在保存前发生变化");
    await writeImmutable(join(dir, asset.file), bytes, MAX_RUNTIME_ASSET_BYTES);
  }
  if (expected.size) fail("部分授权资源缺失");
  await writeImmutable(
    join(root, artifact.designRevision + ".json"),
    Buffer.from(JSON.stringify(artifact) + "\n"),
    MAX_RUNTIME_JSON,
  );
  return { revision: artifact.designRevision, assetFiles: plan.files.length };
}
/** Operator-approved content only. No arbitrary path from URL input. */
export async function loadRuntimeArtifact(artifactRoot: string, revision: string) {
  if (!DIGEST.test(revision)) fail("运行时版本标识无效");
  const root = await trustedRoot(artifactRoot);
  const path = join(root, revision + ".json");
  const artifact = validateRuntimeArtifact(
    JSON.parse((await boundedRead(path, MAX_RUNTIME_JSON)).toString("utf8")),
  );
  if (artifact.designRevision !== revision) fail("运行时版本标识不一致");
  if (artifact.assets.length) {
    const dir = await assetDir(root);
    for (const asset of artifact.assets) {
      const stat = await lstat(join(dir, asset.file));
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== asset.bytes)
        fail("运行时缺失授权资源或文件已变化");
    }
  }
  return artifact;
}
export async function loadRuntimeAsset(
  artifactRoot: string,
  key: string,
): Promise<{ bytes: Buffer; mime: RuntimeAssetMime }> {
  const match = FILE.exec(key);
  if (!match) fail("运行时资源标识无效");
  const root = await trustedRoot(artifactRoot),
    dir = await assetDir(root);
  const bytes = await boundedRead(join(dir, key), MAX_RUNTIME_ASSET_BYTES);
  const mime = MIME_BY_EXT[match[2]];
  if (digest(bytes) !== match[1] || (await inspectAsset(bytes, false)) !== mime)
    fail("运行时授权资源完整性校验失败");
  return { bytes, mime };
}
