import "server-only";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { accessState, getMedia, putMedia } from "../store";
import { fontMimeOf } from "../google-fonts";
import { sourceFontMetadata } from "./teeinblue-text";
import type { TeeinblueImportWarning } from "../../contracts/api/imports";
import {
  assetUrl,
  boundedGet,
  id,
  record,
  records,
  SourceError,
  type RecordValue,
} from "./teeinblue-source";

type Candidate = {
  url: string;
  priority: number;
  kind: "image" | "font";
  raw: Set<string>;
  items: Set<string>;
};
export interface AssetDenial {
  fingerprint: string;
  status: number;
  item: string;
  at: string;
}
export interface ImportedMedia {
  key: string;
  mime: string;
  width: number;
  height: number;
  name: string;
}
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_TOTAL = 120 * 1024 * 1024;
const MAX_ASSETS = 1000;
function warning(warnings: TeeinblueImportWarning[], code: string, item: string, message: string) {
  if (warnings.length < 1000) warnings.push({ code, item, message });
}
function candidates(config: RecordValue, warnings: TeeinblueImportWarning[]) {
  const result = new Map<string, Candidate>();
  const add = (
    value: unknown,
    item: string,
    kind: "image" | "font" = "image",
    license?: unknown,
    priority = 2,
  ) => {
    if (typeof value !== "string" || !value.trim()) return;
    const url = assetUrl(value);
    if (!url) {
      warning(warnings, "asset-host", item, "资源地址不属于已验证的公开图片域名，保留占位");
      return;
    }
    const ext = kind === "font" ? /\.(?:ttf|otf|woff2?)$/i : /\.(?:png|jpe?g|webp|gif)$/i;
    if (
      kind === "font" &&
      typeof license === "string" &&
      /personal[ -]?use[ -]?only|no redistribution|not licensed|noncommercial/i.test(license)
    ) {
      warning(warnings, "font-license", item, "字体标明限制性许可，已跳过");
      return;
    }
    if (!ext.test(new URL(url).pathname)) {
      warning(warnings, "asset-type", item, "不支持的资源格式，保留占位");
      return;
    }
    let c = result.get(url);
    if (!c) {
      c = { url, kind, priority, raw: new Set(), items: new Set() };
      result.set(url, c);
    }
    c.priority = Math.min(c.priority, priority);
    c.raw.add(value);
    c.items.add(item);
  };
  for (const c of records(config.clipart_categories)) {
    if (c.type === "font_category") {
      for (const o of records(c.options)) {
        add(o.url, "font option " + id(o.id), "font", o.license, 0);
        add(o.thumbnail, "font option thumbnail " + id(o.id), "image", undefined, 1);
      }
      continue;
    }
    add(c.thumbnail, "category " + id(c.id));
    for (const o of records(c.options)) {
      add(o.url || o.thumbnail, "option " + id(o.id), "image", undefined, 1);
      // Original local bytes can serve the thumbnail; avoid downloading a second
      // representation of every clipart before essential canvas/mockup assets.
    }
  }
  for (const a of records(config.artworks)) {
    add(a.thumbnail, "artwork thumbnail " + id(a.id));
    for (const t of records(a.data)) {
      add(t.url, "template thumbnail " + id(t.id));
      for (const l of records(t.layers)) {
        if (["clipart", "image", "static_image"].includes(String(l.type))) {
          add(l.url, "layer " + id(l.id), "image", undefined, 0);
          add(l.default_value, "default image " + id(l.id), "image", undefined, 0);
        }
        if (l.type === "text" || l.type === "paragraph") {
          const font = sourceFontMetadata(l);
          // Active Google typography is resolved only via the authenticated
          // Google catalog, never the source/vendor URL or stale custom font.
          if (!font.google && font.active.url)
            add(font.active.url, "layer font " + id(l.id), "font", font.active.license, 0);
        }
      }
    }
  }
  for (const p of records(config.campaign_products)) {
    add(record(p.product).thumbnail, "product " + id(p.product_id));
    for (const m of records(p.campaign_mockups)) {
      for (const field of ["url", "thumbnail", "preview_url", "preview_thumbnail"])
        add(m[field], "mockup " + id(m.id), "image", undefined, field === "url" ? 0 : 2);
      for (const l of records(m.layers))
        add(l.url, "mockup layer " + id(l.id), "image", undefined, 0);
      // Masks may be part of rendering logic; not copied because the native
      // transform/mask semantics differ and are reported by the product mapper.
    }
  }
  return [...result.values()].sort((a, b) => a.priority - b.priority);
}
function sniff(bytes: Uint8Array) {
  const b = Buffer.from(bytes);
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (b.toString("ascii", 0, 3) === "GIF") return "image/gif";
}
export async function downloadTeeinblueAssets(
  config: RecordValue,
  downloadAssets: boolean,
  warnings: TeeinblueImportWarning[],
  onProgress: (done: number, total: number, succeeded: number) => Promise<void>,
  initial: ReadonlyMap<string, string> = new Map(),
  deniedFingerprints: ReadonlySet<string> = new Set(),
  deniedItems: ReadonlySet<string> = new Set(),
  onDenied: (entry: AssetDenial) => Promise<void> = async () => {},
) {
  const assetUrls = new Map(initial),
    media: ImportedMedia[] = [];
  if (!downloadAssets) {
    warning(warnings, "asset-rights", "campaign", "已选择仅导入结构，图片和字体使用占位");
    return { assetUrls, media };
  }
  warning(
    warnings,
    "source-license",
    "campaign",
    "源图片和字体为公开页面引用，本地下载不等于取得商业再授权；此导入仅生成草稿，发布前需自行核对许可。",
  );
  const all = candidates(config, warnings),
    assets = all.slice(0, MAX_ASSETS);
  if (all.length > MAX_ASSETS)
    warning(warnings, "asset-count", "campaign", "超过单次资源数量上限，剩余资源使用占位");
  let next = 0,
    done = 0,
    totalBytes = 0,
    blocked = false,
    succeeded = 0,
    accessDenials = 0;
  const deadline = Date.now() + 12 * 60_000;
  const known = new Set<string>();
  const reused = new Map<string, string>();
  for (const [raw, local] of initial) {
    const url = assetUrl(raw);
    if (url && /^\/api\/customization\/media\/[a-f0-9-]{32,128}$/i.test(local))
      reused.set(url, local);
  }

  async function worker() {
    while (!blocked && Date.now() < deadline && totalBytes < MAX_TOTAL) {
      const c = assets[next++];
      if (!c) return;
      try {
        const existingUrl = reused.get(c.url);
        if (existingUrl) {
          for (const raw of c.raw) assetUrls.set(raw, existingUrl);
          succeeded++;
          continue;
        }
        const denialKey = createHash("sha256").update(c.url).digest("hex");
        if (
          deniedFingerprints.has(denialKey) ||
          [...c.items].some((item) => deniedItems.has(item))
        ) {
          warning(
            warnings,
            "asset-denied-skip",
            [...c.items][0],
            "此确切资源此前拒绝访问，已跳过，不再次请求",
          );
          await onDenied({
            fingerprint: denialKey,
            status: 403,
            item: [...c.items][0],
            at: new Date().toISOString(),
          });
          continue;
        }
        const body = await boundedGet(
          c.url,
          MAX_IMAGE,
          c.kind === "font"
            ? "font/ttf,font/otf,font/woff,font/woff2,application/octet-stream"
            : "image/png,image/jpeg,image/webp,image/gif",
        );
        accessDenials = 0;
        totalBytes += body.bytes.byteLength;
        if (totalBytes > MAX_TOTAL) {
          warning(
            warnings,
            "asset-budget",
            [...c.items][0],
            "资源总大小超过上限，剩余资源使用占位",
          );
          blocked = true;
          continue;
        }
        const mime = c.kind === "font" ? fontMimeOf(body.bytes) : sniff(body.bytes);
        const contentType = body.contentType.toLowerCase();
        const generic = /^(application\/octet-stream|binary\/octet-stream)/.test(contentType);
        if (
          !mime ||
          !(
            generic ||
            (c.kind === "font" &&
              /^(font\/|application\/(?:font|x-font|vnd.ms-font))/.test(contentType)) ||
            (c.kind === "image" && contentType.startsWith("image/"))
          )
        )
          throw new Error("invalid");
        const buffer = Buffer.from(body.bytes);
        let dimensions = { width: 0, height: 0 };
        if (c.kind === "image") {
          const image = sharp(buffer, {
            limitInputPixels: 40_000_000,
            animated: false,
          });
          const meta = await image.metadata();
          if (!meta.width || !meta.height || meta.width * meta.height > 40_000_000)
            throw new Error("dimensions");
          await image.resize({ width: 1, height: 1, fit: "inside" }).png().toBuffer();
          dimensions = { width: meta.width, height: meta.height };
        }
        const sha256 = createHash("sha256").update(buffer).digest("hex");
        // ZIP and link imports may have different storage keys for the same
        // authorized bytes. Match by MIME, length and SHA-256, not URL.
        const matched = await accessState(
          false,
          async (state, media) => {
            const privateKeys = new Set(
              (state.records.media ?? [])
                .filter((m) => m.upload_scope === "storefront")
                .map((m) => m.key),
            );
            const candidates = await media.match([{ sha256, mime, bytes: buffer.length }]);
            return {
              key: candidates.find((item) => !privateKeys.has(item.media_key))?.media_key,
              privateHash: privateKeys.has(sha256),
            };
          },
          ["media"],
        );
        const key = matched.key ?? (matched.privateHash ? randomUUID() : sha256);
        if (!known.has(key)) {
          const existing = await getMedia(key);
          if (!existing) {
            try {
              await putMedia(key, mime, buffer);
            } catch (error) {
              if (!(await getMedia(key))) throw error;
            }
          }
          known.add(key);
          media.push({
            key,
            mime,
            ...dimensions,
            name: c.kind === "font" ? "Teeinblue imported font" : "Teeinblue imported image",
          });
        }
        for (const raw of c.raw) assetUrls.set(raw, "/api/customization/media/" + key);
        succeeded++;
      } catch (error) {
        if (error instanceof SourceError && error.status === 429) {
          blocked = true;
          warning(
            warnings,
            "asset-provider-blocked",
            [...c.items][0],
            error.message + "，停止整个资源下载",
          );
        } else if (error instanceof SourceError && [401, 403].includes(error.status)) {
          const entry = {
            fingerprint: createHash("sha256").update(c.url).digest("hex"),
            status: error.status,
            item: [...c.items][0],
            at: new Date().toISOString(),
          };
          await onDenied(entry);
          accessDenials++;
          warning(
            warnings,
            "asset-denied",
            entry.item,
            "该确切资源拒绝访问，已记录并跳过，不尝试绕过",
          );
          if (accessDenials >= 3) {
            blocked = true;
            warning(
              warnings,
              "asset-provider-blocked",
              entry.item,
              "连续多个资源拒绝访问，停止整个下载",
            );
          }
        } else
          warning(
            warnings,
            "asset-download",
            [...c.items][0],
            "图片/字体不可用、格式无效或超限，保留占位",
          );
      } finally {
        done++;
        await onProgress(done, assets.length, succeeded);
      }
    }
  }
  await onProgress(0, assets.length, 0);
  await Promise.all(Array.from({ length: Math.min(3, assets.length) }, () => worker()));
  if (done < assets.length)
    warning(
      warnings,
      "asset-incomplete",
      "campaign",
      "部分资源因限流、时间或容量限制未下载，已保留占位",
    );
  return { assetUrls, media };
}
