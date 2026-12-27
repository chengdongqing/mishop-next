import type { TeeinblueImportCounts } from "../../contracts/api/imports";

const SHOP = /^[a-z0-9][a-z0-9-]{0,61}\.myshopify\.com$/;
const PRODUCT = /^\/products\/([a-zA-Z0-9][a-zA-Z0-9-]{0,199})\/?$/;
const CAMPAIGN = /^\/api\/merchant\/campaigns\/(\d{1,20})\.json$/;
export const CDN_HOST = "teeinblue-cdn.nyc3.cdn.digitaloceanspaces.com";
export const PLACEHOLDER = "/pod-assets/teeinblue-import-placeholder.svg";
export type RecordValue = Record<string, unknown>;
export const record = (value: unknown): RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordValue)
    : {};
export const records = (value: unknown): RecordValue[] =>
  Array.isArray(value) ? value.map(record) : [];
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const id = (value: unknown): string =>
  (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
  (typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value))
    ? String(value)
    : "";
export const label = (value: unknown, fallback: string, length = 150): string =>
  (typeof value === "string"
    ? value
        .replace(/[<>\u0000-\u001f\u007f]/g, "")
        .trim()
        .slice(0, length)
    : "") || fallback;
export const number = (value: unknown, fallback = 0, min = -24000, max = 24000): number => {
  const n =
    typeof value === "number" || (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value))
      ? Number(value)
      : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export class SourceError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
type Source =
  | { kind: "product"; sourceUrl: string; shop: string; productJsonUrl: string }
  | {
      kind: "config";
      sourceUrl: string;
      shop: string;
      productId: string;
      configUrl: string;
    };
export function parseTeeinblueSource(value: string): Source {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new SourceError("请输入有效的 Shopify 商品链接或 Teeinblue 公开配置链接");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash)
    throw new SourceError("仅支持无登录凭据的 HTTPS 商品链接");
  const host = url.hostname.toLowerCase();
  const product = PRODUCT.exec(url.pathname);
  if (SHOP.test(host) && product) {
    const path = "/products/" + product[1];
    return {
      kind: "product",
      sourceUrl: "https://" + host + path,
      shop: host,
      productJsonUrl: "https://" + host + path + ".js",
    };
  }
  const campaign = CAMPAIGN.exec(url.pathname);
  if (host !== "api.teeinblue.com" || !campaign)
    throw new SourceError("仅支持 Shopify 商品页或 Teeinblue 公开 campaign JSON 地址");
  const shop = url.searchParams.get("shop") || "";
  const version = url.searchParams.get("v");
  if (!SHOP.test(shop) || (version !== null && !/^\d{1,20}$/.test(version)))
    throw new SourceError("配置地址的 shop 或 v 无效");
  for (const key of url.searchParams.keys())
    if (!["shop", "v"].includes(key) || url.searchParams.getAll(key).length !== 1)
      throw new SourceError("配置地址包含不支持的查询字段");
  const configUrl =
    "https://api.teeinblue.com/api/merchant/campaigns/" +
    campaign[1] +
    ".json?shop=" +
    shop +
    (version ? "&v=" + version : "");
  return {
    kind: "config",
    sourceUrl: configUrl,
    shop,
    productId: campaign[1],
    configUrl,
  };
}

export async function boundedGet(
  url: string,
  limit: number,
  accept: string,
  origin?: string,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      headers: {
        Accept: accept,
        ...(origin ? { Origin: origin, Referer: origin + "/" } : {}),
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new SourceError("来源服务连接超时或不可用", 502);
  }
  if (res.status === 429 || res.status === 403 || res.status === 401) {
    await res.body?.cancel().catch(() => {});
    throw new SourceError(
      res.status === 429 ? "来源服务限流，请稍后重试" : "来源拒绝匿名访问，未尝试绕过权限",
      res.status,
    );
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => {});
    throw new SourceError("来源服务返回不可用响应（" + res.status + "），请检查公开链接", 502);
  }
  if (Number(res.headers.get("content-length") || 0) > limit) {
    await res.body.cancel().catch(() => {});
    throw new SourceError("来源文件超过大小限制", 413);
  }
  const reader = res.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new SourceError("来源文件超过大小限制", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, contentType: res.headers.get("content-type") || "" };
}
async function readJson(url: string, origin?: string) {
  const body = await boundedGet(url, 4 * 1024 * 1024, "application/json, text/javascript", origin);
  if (!/(?:json|javascript)/i.test(body.contentType))
    throw new SourceError("来源不是公开 JSON 配置", 502);
  try {
    return record(JSON.parse(new TextDecoder().decode(body.bytes)));
  } catch {
    throw new SourceError("来源 JSON 格式无效", 502);
  }
}
export async function fetchTeeinblueConfig(sourceUrl: string) {
  const source = parseTeeinblueSource(sourceUrl);
  let productId: string, configUrl: string;
  if (source.kind === "product") {
    const publicProduct = await readJson(source.productJsonUrl);
    productId = id(publicProduct.id);
    if (!/^\d{1,20}$/.test(productId)) throw new SourceError("Shopify 商品数据缺少有效 ID");
    configUrl =
      "https://api.teeinblue.com/api/merchant/campaigns/" + productId + ".json?shop=" + source.shop;
  } else {
    productId = source.productId;
    configUrl = source.configUrl;
  }
  const config = await readJson(configUrl, "https://" + source.shop);
  if (
    config.shop_name &&
    config.shop_name !== source.shop &&
    config.shop_name !== source.shop.replace(".myshopify.com", "")
  )
    throw new SourceError("配置与所选 Shopify 店铺不匹配");
  validateConfig(config);
  return {
    sourceUrl: source.sourceUrl,
    sourceIdentity: source.shop + ":" + productId,
    config,
  };
}
export function validateConfig(config: RecordValue): TeeinblueImportCounts {
  const art = records(config.artworks),
    cp = records(config.campaign_products),
    cats = records(config.clipart_categories);
  const templates = art.flatMap((a) => records(a.data)),
    layers = templates.flatMap((t) => records(t.layers));
  const counts = {
    artworks: art.length,
    templates: templates.length,
    layers: layers.length,
    products: cp.length,
    variants: cp.reduce((n, p) => n + records(p.campaign_variants).length, 0),
    mockups: cp.reduce((n, p) => n + records(p.campaign_mockups).length, 0),
    categories: cats.length,
    options: cats.reduce((n, c) => n + records(c.options).length, 0),
  };
  if (!id(config.id) || !counts.artworks || !counts.templates || !counts.products)
    throw new SourceError("该公开链接不是可识别的 Teeinblue 营销活动结构");
  if (
    counts.artworks > 10 ||
    counts.templates > 100 ||
    counts.layers > 5000 ||
    counts.products > 20 ||
    counts.variants > 500 ||
    counts.mockups > 200 ||
    counts.categories > 500 ||
    counts.options > 2000 ||
    templates.some((t) => records(t.layers).length > 500)
  )
    throw new SourceError("来源设计超出单次导入数量限制", 413);
  return counts;
}
export function assetUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048 || !value.trim()) return;
  const decoded = value.trim();
  if (decoded.includes("\\") || decoded.includes("..") || /%(?:2e|2f|5c)/i.test(decoded)) return;
  let u: URL;
  try {
    if (/^users\/[a-zA-Z0-9_./-]+$/.test(decoded))
      u = new URL("https://" + CDN_HOST + "/" + decoded);
    else u = new URL(decoded);
  } catch {
    return;
  }
  if (
    u.protocol !== "https:" ||
    u.hostname !== CDN_HOST ||
    u.username ||
    u.password ||
    u.port ||
    u.hash ||
    u.search
  )
    return;
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(u.pathname)) return;
  return u.href;
}
