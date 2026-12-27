import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { isAbsolute } from "node:path";

/** File-only consumer for the Shoppaas-POD native-preview v1 contract.
 * MiShop verifies the operator's artifact and constructs a trusted runtime
 * link. It does not duplicate the native renderer or enable checkout. */
const MAX_JSON = 16 * 1024 * 1024;
const MAX_ASSETS = 1500;
const DIGEST = /^[a-f0-9]{64}$/;
const LOCAL =
  /^\/(?:api\/(?:media|google-font|v1\/assets|v1\/fonts\/google\/assets)\/|pod-(?:demo|assets|shapes|fonts)\/)[A-Za-z0-9._/-]+$/;
const MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "font/woff": "woff",
  "font/woff2": "woff2",
  "font/ttf": "ttf",
  "font/otf": "otf",
};
type Data = Record<string, unknown>;
export interface PortableRuntimeAsset {
  source: string;
  file: string;
  sha256: string;
  mime: string;
  bytes: number;
}
export interface PortableRuntimeArtifact {
  kind: "shoppaas.pod.runtime";
  version: 1;
  profile: "native-preview";
  campaignId: number;
  podProductId: number;
  designRevision: string;
  campaign: Data;
  assets: PortableRuntimeAsset[];
}
export interface RuntimeBindingIdentity {
  campaignId: number;
  podProductId: number;
  designRevision: string;
  podSkuId?: number;
}
export interface RuntimePreviewTarget {
  href: string;
  title: string;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  previewOnly: true;
}
const record = (value: unknown): Data =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};
function fail(message: string): never {
  throw new Error(message);
}
function id(value: unknown, label: string): number {
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isSafeInteger(n) || n <= 0) fail(label + "编号无效");
  return n;
}
function rows(value: unknown, limit: number, label: string): Data[] {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    value.some((v) => !v || typeof v !== "object" || Array.isArray(v))
  )
    fail(label + "格式无效");
  return value as Data[];
}
/** Canonical JSON digest from POD runtime protocol, not a second renderer.
 * Both sides sort object keys; array order remains meaningful. */
export function canonicalRuntimeJson(value: unknown): string {
  let nodes = 0;
  const walk = (item: unknown, depth: number): unknown => {
    if (depth > 64 || ++nodes > 400_000) fail("POD 运行时数据超限");
    if (item === null || typeof item === "boolean" || typeof item === "string") return item;
    if (typeof item === "number" && Number.isFinite(item)) return item;
    if (Array.isArray(item)) return item.map((child) => walk(child, depth + 1));
    if (item && typeof item === "object") {
      const keys = Object.keys(item).sort();
      if (
        keys.some(
          (key) =>
            ["__proto__", "constructor", "prototype"].includes(key) ||
            /^(?:api[_-]?key|password|secret|authorization|credential|access[_-]?token|session[_-]?token)$/i.test(
              key,
            ),
        )
      )
        fail("运行时配置含不允许的字段");
      return Object.fromEntries(
        keys
          .filter((key) => (item as Data)[key] !== undefined)
          .map((key) => [key, walk((item as Data)[key], depth + 1)]),
      );
    }
    return fail("运行时配置不是有效 JSON");
  };
  const json = JSON.stringify(walk(value, 0));
  if (Buffer.byteLength(json) > MAX_JSON) fail("POD 运行时文件过大");
  return json;
}
export function parsePortableRuntimeArtifact(
  raw: unknown,
  expected?: RuntimeBindingIdentity,
): PortableRuntimeArtifact {
  const value = record(JSON.parse(canonicalRuntimeJson(raw)));
  if (
    value.kind !== "shoppaas.pod.runtime" ||
    value.version !== 1 ||
    value.profile !== "native-preview" ||
    Object.keys(value).some(
      (key) =>
        ![
          "kind",
          "version",
          "profile",
          "campaignId",
          "podProductId",
          "designRevision",
          "campaign",
          "assets",
        ].includes(key),
    )
  )
    fail("未知 POD 运行时协议");
  const campaignId = id(value.campaignId, "POD 活动"),
    podProductId = id(value.podProductId, "POD 商品");
  const revision = String(value.designRevision);
  const { designRevision: _, ...payload } = value;
  if (
    !DIGEST.test(revision) ||
    createHash("sha256").update(canonicalRuntimeJson(payload)).digest("hex") !== revision
  )
    fail("POD 运行时版本摘要不一致");
  if (
    expected &&
    (expected.campaignId !== campaignId ||
      expected.podProductId !== podProductId ||
      expected.designRevision !== revision)
  )
    fail("运行时与商城绑定的商品或版本不一致");
  const campaign = record(value.campaign);
  if (campaign.published !== true || campaign.id !== campaignId) fail("禁止使用未发布的 POD 活动");
  const products = rows(campaign.products, 1, "POD 活动商品");
  if (
    products.length !== 1 ||
    products[0].productId !== podProductId ||
    record(products[0].product).id !== podProductId ||
    record(products[0].product).enabled !== true
  )
    fail("POD 商品绑定不完整");
  const areas = rows(products[0].printAreas, 100, "打印区域");
  if (
    !areas.length ||
    areas.some(
      (area) =>
        record(area.artwork).published !== true || record(area.artwork).id !== area.artworkId,
    )
  )
    fail("POD 发布设计不完整");
  const assets = rows(value.assets, MAX_ASSETS, "资源清单");
  const seen = new Set<string>();
  let total = 0;
  for (const asset of assets) {
    const source = String(asset.source),
      sha = String(asset.sha256),
      ext = MIME[String(asset.mime)],
      bytes = Number(asset.bytes);
    if (
      !LOCAL.test(source) ||
      source.includes("..") ||
      source.includes("//") ||
      !DIGEST.test(sha) ||
      !ext ||
      asset.file !== sha + "." + ext ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > 20 * 1024 * 1024 ||
      seen.has(source)
    )
      fail("POD 授权资源记录无效");
    seen.add(source);
    total += bytes;
    if (total > 512 * 1024 * 1024) fail("POD 授权资源总大小超限");
  }
  return value as unknown as PortableRuntimeArtifact;
}

/** Explicit operator-configured POD runtime origin only; no arbitrary URL
 * from a buyer, no HTTP fetch, no iframe/postMessage/session transfer. */
export function createRuntimePreviewTarget(
  artifact: PortableRuntimeArtifact,
  expected: RuntimeBindingIdentity,
  configuredOrigin: string,
): RuntimePreviewTarget {
  const approved = parsePortableRuntimeArtifact(artifact, expected);
  let origin: URL;
  try {
    origin = new URL(configuredOrigin);
  } catch {
    return fail("请配置可信 POD 运行时地址");
  }
  if (
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    !(
      origin.protocol === "https:" ||
      (origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
    )
  )
    fail("POD 运行时地址必须是明确配置的 HTTPS 或本机 HTTP origin");
  const product = record(rows(approved.campaign.products, 1, "活动商品")[0].product);
  const variants = rows(product.variants, 150, "POD 商品规格");
  const sku = expected.podSkuId;
  if (variants.length) {
    if (!sku || !variants.some((variant) => variant.id === sku && variant.enabled === true))
      fail("商城绑定未指定有效 POD 规格");
  } else if (sku !== undefined && record(product.baseVariant).id !== sku)
    fail("POD 规格编号不匹配");
  const url = new URL("/runtime-preview", origin.origin);
  url.searchParams.set("revision", approved.designRevision);
  url.searchParams.set("campaignId", String(approved.campaignId));
  url.searchParams.set("productId", String(approved.podProductId));
  if (sku !== undefined) url.searchParams.set("skuId", String(sku));
  return {
    href: url.href,
    title:
      typeof approved.campaign.name === "string" ? approved.campaign.name : "POD 已发布设计预览",
    campaignId: approved.campaignId,
    podProductId: approved.podProductId,
    designRevision: approved.designRevision,
    previewOnly: true,
  };
}

export async function readApprovedRuntimeArtifact(path: string, expected?: RuntimeBindingIdentity) {
  if (!isAbsolute(path)) fail("运行时文件必须是管理员配置的绝对路径");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > MAX_JSON) fail("运行时文件无效或过大");
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!result.bytesRead) break;
      offset += result.bytesRead;
    }
    if (offset !== stat.size) fail("运行时文件正在变化");
    return parsePortableRuntimeArtifact(
      JSON.parse(bytes.subarray(0, offset).toString("utf8")),
      expected,
    );
  } finally {
    await file.close();
  }
}
