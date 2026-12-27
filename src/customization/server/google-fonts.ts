import { createHash } from "node:crypto";

const CATALOG_URL = "https://www.googleapis.com/webfonts/v1/webfonts";
const CATALOG_TTL = 6 * 60 * 60 * 1000;
const STALE_TTL = 7 * 24 * 60 * 60 * 1000;
const REFRESH_RETRY_DELAY = 60 * 1000;
const MAX_CATALOG_BYTES = 16 * 1024 * 1024;
const MAX_FONT_BYTES = 32 * 1024 * 1024;
const ASSET_PREFIX = "/api/customization/google-font/";
const STORAGE_PREFIX = "google-font-";

export class GoogleFontsError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type FontAsset = { mime: string; bytes: Uint8Array };
type FontFamily = {
  family: string;
  category: string;
  files: Record<string, string>;
  kind: string;
  lastModified: string;
  menu: string;
  subsets: string[];
  variants: string[];
  version: string;
};
type Catalog = {
  families: FontFamily[];
  byFamily: Map<string, FontFamily>;
  byAsset: Map<string, string>;
};
type Options = {
  apiKey(): string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
  readAsset(key: string): Promise<FontAsset | undefined>;
  writeAsset(key: string, mime: string, bytes: Buffer): Promise<void>;
};

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const normalized = (value: string) => value.normalize("NFKC").trim().toLowerCase();
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/**
 * Only the versioned file URLs provided by Google's Developer API are
 * eligible. The API may return http URLs; upgrade those to HTTPS instead of
 * permitting plaintext font downloads. Neither user URLs nor redirects are
 * accepted, even on the administrator route.
 */
function vettedFontUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.hostname !== "fonts.gstatic.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/s\/(?:[a-z0-9_.-]+\/)+[a-z0-9_.-]+\.(?:woff2?|ttf|otf)$/i.test(url.pathname)
    )
      return;
    url.protocol = "https:";
    return url.toString();
  } catch {
    return undefined;
  }
}

function parseCatalog(data: unknown): Catalog {
  if (!isRecord(data) || !Array.isArray(data.items) || data.items.length > 10000)
    throw new GoogleFontsError("Google Fonts 返回了无效的字体目录", 502);
  const families: FontFamily[] = [];
  const byFamily = new Map<string, FontFamily>();
  const byAsset = new Map<string, string>();
  for (const item of data.items) {
    if (
      !isRecord(item) ||
      typeof item.family !== "string" ||
      !item.family.trim() ||
      item.family.length > 150 ||
      !Array.isArray(item.variants) ||
      !isRecord(item.files)
    )
      continue;
    const familyKey = normalized(item.family);
    if (byFamily.has(familyKey)) continue;
    const files: Record<string, string> = Object.create(null);
    const variants: string[] = [];
    for (const variant of item.variants) {
      if (
        typeof variant !== "string" ||
        !/^(?:regular|italic|[1-9][0-9]{0,3}(?:italic)?)$/.test(variant) ||
        Object.hasOwn(files, variant)
      )
        continue;
      const url = vettedFontUrl(item.files[variant]);
      if (!url) continue;
      const assetId = digest(url);
      byAsset.set(assetId, url);
      files[variant] = ASSET_PREFIX + assetId;
      variants.push(variant);
    }
    if (!variants.length) continue;
    const family: FontFamily = {
      family: item.family.trim(),
      category: typeof item.category === "string" ? item.category : "",
      files,
      kind: "webfonts#webfont",
      lastModified: typeof item.lastModified === "string" ? item.lastModified : "",
      // The picker does not consume Google's menu-font URL.
      menu: "",
      subsets: Array.isArray(item.subsets)
        ? item.subsets.filter((entry): entry is string => typeof entry === "string").slice(0, 100)
        : [],
      variants,
      version: typeof item.version === "string" ? item.version : "",
    };
    families.push(family);
    byFamily.set(familyKey, family);
  }
  if (!families.length) throw new GoogleFontsError("Google Fonts 返回的字体目录为空", 502);
  return { families, byFamily, byAsset };
}

async function readBounded(response: Response, maximum: number, error: string) {
  const size = Number(response.headers.get("content-length") || 0);
  if (!response.body || size > maximum) {
    await response.body?.cancel().catch(() => {});
    throw new GoogleFontsError(error, 502);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximum) {
        await reader.cancel().catch(() => {});
        throw new GoogleFontsError(error, 502);
      }
      chunks.push(value);
    }
  } catch (e) {
    if (e instanceof GoogleFontsError) throw e;
    throw new GoogleFontsError(error, 502);
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, length);
}

export function fontMimeOf(bytes: Uint8Array) {
  if (bytes.byteLength < 12) return "";
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = data.toString("ascii", 0, 4);
  if (tag === "wOFF" || tag === "wOF2") {
    const minimum = tag === "wOFF" ? 44 : 48;
    return data.length >= minimum &&
      data.readUInt32BE(8) === data.length &&
      data.readUInt16BE(12) > 0
      ? tag === "wOFF"
        ? "font/woff"
        : "font/woff2"
      : "";
  }
  if (tag === "OTTO" || data.readUInt32BE(0) === 0x00010000) {
    const tables = data.readUInt16BE(4);
    return tables > 0 && data.length >= 12 + 16 * tables
      ? tag === "OTTO"
        ? "font/otf"
        : "font/ttf"
      : "";
  }
  return "";
}

function validAsset(asset: FontAsset | undefined): asset is FontAsset {
  return (
    !!asset &&
    asset.bytes.byteLength <= MAX_FONT_BYTES &&
    !!fontMimeOf(asset.bytes) &&
    fontMimeOf(asset.bytes) === asset.mime
  );
}

export function createGoogleFontsService(options: Options) {
  const fetcher = options.fetch ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  let cache:
    | {
        scope: string;
        catalog: Catalog;
        fetchedAt: number;
        retryAfter?: number;
      }
    | undefined;
  let refreshing: { scope: string; pending: Promise<Catalog> } | undefined;
  const assetLoads = new Map<string, Promise<FontAsset>>();

  async function fetchCatalog(apiKey: string) {
    const url = new URL(CATALOG_URL);
    url.searchParams.set("key", apiKey);
    url.searchParams.set("sort", "popularity");
    // Developer API returns complete static variant files, including all
    // supported scripts. Request WOFF2 for smaller persisted/exported assets.
    url.searchParams.set("capability", "WOFF2");
    let response: Response;
    try {
      response = await fetcher(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      // Do not propagate the provider URL containing the secret API key.
      throw new GoogleFontsError("无法连接 Google Fonts 服务，请稍后重试", 503);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 401 || response.status === 403)
        throw new GoogleFontsError("Google Fonts API Key 无效、受限或尚未启用 API", 503);
      if (response.status === 429)
        throw new GoogleFontsError("Google Fonts 请求额度暂时不足，请稍后重试", 503);
      throw new GoogleFontsError("Google Fonts 服务暂时不可用，请稍后重试", 503);
    }
    const bytes = await readBounded(response, MAX_CATALOG_BYTES, "Google Fonts 字体目录无效或过大");
    let data: unknown;
    try {
      data = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new GoogleFontsError("Google Fonts 返回了无效的字体目录", 502);
    }
    return parseCatalog(data);
  }

  async function catalog(): Promise<Catalog> {
    const key = options.apiKey()?.trim();
    if (!key)
      throw new GoogleFontsError(
        "服务器尚未配置 Google Fonts API Key；可继续使用已加载字体或上传自定义字体",
        503,
      );
    const scope = digest(key);
    if (
      cache?.scope === scope &&
      (now() - cache.fetchedAt < CATALOG_TTL ||
        (now() < (cache.retryAfter || 0) && now() - cache.fetchedAt < STALE_TTL))
    )
      return cache.catalog;
    if (refreshing?.scope === scope) return refreshing.pending;
    const pending = fetchCatalog(key)
      .then((value) => {
        if (refreshing?.pending === pending) cache = { scope, catalog: value, fetchedAt: now() };
        return value;
      })
      .catch((error) => {
        // Temporary outage: use last good catalog, but never hide a missing key.
        if (cache?.scope === scope && now() - cache.fetchedAt < STALE_TTL) {
          cache.retryAfter = now() + REFRESH_RETRY_DELAY;
          return cache.catalog;
        }
        throw error;
      })
      .finally(() => {
        if (refreshing?.pending === pending) refreshing = undefined;
      });
    refreshing = { scope, pending };
    return pending;
  }

  async function families(name: unknown = "") {
    if (typeof name !== "string" || name.length > 150)
      throw new GoogleFontsError("字体搜索关键词无效", 400);
    const keyword = normalized(name);
    const { families } = await catalog();
    return families
      .filter((item) => normalized(item.family).includes(keyword))
      .slice(0, 100)
      .map((item) => item.family);
  }

  async function variants(family: unknown) {
    if (typeof family !== "string" || !family.trim() || family.length > 150)
      throw new GoogleFontsError("字体名称无效", 400);
    const result = (await catalog()).byFamily.get(normalized(family));
    if (!result) throw new GoogleFontsError("未找到该 Google 字体", 404);
    return result;
  }

  async function loadAsset(assetId: string): Promise<FontAsset> {
    const source = (await catalog()).byAsset.get(assetId);
    if (!source) throw new GoogleFontsError("未找到该 Google 字体文件", 404);
    let response: Response;
    try {
      response = await fetcher(source, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new GoogleFontsError("无法下载 Google 字体文件，请稍后重试", 503);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new GoogleFontsError("Google 字体文件暂不可用", 502);
    }
    const bytes = await readBounded(response, MAX_FONT_BYTES, "Google 字体文件无效或超过 32 MB");
    const mime = fontMimeOf(bytes);
    if (!mime) throw new GoogleFontsError("Google 字体文件格式无效", 502);
    const storageKey = STORAGE_PREFIX + assetId;
    try {
      await options.writeAsset(storageKey, mime, bytes);
      return { mime, bytes };
    } catch {
      // Another process may have fetched the same immutable variant while
      // this request was in progress. Keep its already persisted bytes.
      const existing = await options.readAsset(storageKey);
      if (validAsset(existing)) return existing;
      throw new GoogleFontsError("字体文件保存失败，请检查服务器存储", 503);
    }
  }

  async function asset(assetId: string, admin: boolean): Promise<FontAsset> {
    if (!/^[a-f0-9]{64}$/.test(assetId)) throw new GoogleFontsError("字体文件不存在", 404);
    const existing = await options.readAsset(STORAGE_PREFIX + assetId);
    if (validAsset(existing)) return existing;
    // Public customers may use downloaded assets of published designs, but
    // must never trigger upstream requests or populate the durable cache.
    if (!admin || existing) throw new GoogleFontsError("字体文件不存在或无效", 404);
    const previous = assetLoads.get(assetId);
    if (previous) return previous;
    const pending = loadAsset(assetId).finally(() => assetLoads.delete(assetId));
    assetLoads.set(assetId, pending);
    return pending;
  }

  return { families, variants, asset };
}
