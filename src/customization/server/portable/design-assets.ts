import "server-only";
import { lstat, readFile, realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { fontMimeOf } from "@pod/server/google-fonts";

const mediaRef = /^\/api\/customization\/(?:v1\/assets|media)\/([A-Za-z0-9_-]{1,128})$/;
const fontRef = /^\/api\/customization\/(?:v1\/fonts\/google\/assets|google-font)\/([a-f0-9]{64})$/;
const builtInRef = /^\/pod-(?:demo|assets|shapes|fonts|upload)\/[A-Za-z0-9._/-]+$/;

export function designAssetLocation(source: string) {
  const media = mediaRef.exec(source),
    font = fontRef.exec(source);
  if (media) return { kind: "media" as const, storageKey: media[1] };
  if (font) return { kind: "media" as const, storageKey: "google-font-" + font[1] };
  if (
    builtInRef.test(source) &&
    !source.includes("..") &&
    !source.includes("//") &&
    !source.includes("teeinblue-import-placeholder")
  )
    return { kind: "builtin" as const, storageKey: source };
  throw Error("设计含未授权资源或仍为导入占位图");
}

export function designAssetMime(bytes: Buffer, kind: "media" | "builtin", source: string) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (bytes.toString("ascii", 0, 3) === "GIF") return "image/gif";
  const font = fontMimeOf(bytes);
  if (font) return font;
  // Only repository-provisioned, known static SVG paths; never database-uploaded SVG.
  if (
    kind === "builtin" &&
    source.endsWith(".svg") &&
    /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(
      bytes.toString("utf8", 0, Math.min(bytes.length, 512)),
    )
  )
    return "image/svg+xml";
  return "";
}

export async function readBuiltinDesignAsset(storageKey: string, maxBytes: number) {
  const asset = designAssetLocation(storageKey);
  if (asset.kind !== "builtin") throw Error("静态资源路径无效");
  const publicRoot = await realpath(join(process.cwd(), "public"));
  const path = resolve(publicRoot, "." + asset.storageKey);
  if (!path.startsWith(publicRoot + sep)) throw Error("静态资源路径越界");
  // Next traces the approved public asset directories explicitly.
  const info = await lstat(/* turbopackIgnore: true */ path);
  if (
    !info.isFile() ||
    info.size < 1 ||
    info.size > maxBytes ||
    (await realpath(/* turbopackIgnore: true */ path)) !== path
  )
    throw Error("静态资源不可用");
  const bytes = await readFile(/* turbopackIgnore: true */ path);
  if (!bytes.length || bytes.length > maxBytes) throw Error("静态资源过大");
  return bytes;
}
