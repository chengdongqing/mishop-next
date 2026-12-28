import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache, updateTag } from "next/cache";
import { databaseUrl } from "@/infrastructure/config";

/** Only pure, serializable, publicly visible content may enter this cache.
 * No authentication, session/cookie reads, user state, live price/stock or SKU revisions. */
export const PUBLIC_TAGS = {
  header: "shop:header",
  hotNames: "shop:hot-names",
  hero: "shop:hero",
  bricks: "shop:bricks",
  quickLinks: "shop:quick-links",
  banners: "shop:banners",
  videos: "shop:videos",
  legal: (kind: string, locale: string) => `shop:legal:${kind}:${locale}`,
  product: (id: number) => `shop:product:${id}`,
} as const;

export const HOME_CONTENT_TAGS = [
  PUBLIC_TAGS.header,
  PUBLIC_TAGS.hero,
  PUBLIC_TAGS.bricks,
  PUBLIC_TAGS.quickLinks,
  PUBLIC_TAGS.banners,
  PUBLIC_TAGS.videos,
] as const;

/** The database namespace prevents a switched development/fixture database from
 * inheriting another catalog's cached content. The connection string is never
 * stored or logged, and cache keys contain no user identifiers or credentials. */
export async function publicData<T>(
  key: readonly string[],
  tags: readonly string[],
  read: () => Promise<T>,
  revalidate = 300,
): Promise<T> {
  // Direct repository tests deliberately exercise SQL against disposable tables.
  if (process.env.NODE_ENV === "test") return read();
  const namespace = createHash("sha256").update(databaseUrl()).digest("hex").slice(0, 24);
  return unstable_cache(read, ["mishop-public-v1", namespace, ...key], {
    tags: [...tags],
    revalidate,
  })();
}

/** Only Server Actions call this, after a successful committed mutation. */
export function expirePublicTags(tags: readonly string[]) {
  for (const tag of new Set(tags)) {
    try {
      updateTag(tag);
    } catch {
      console.warn("Public content cache invalidation unavailable; bounded TTL will recover.");
    }
  }
}

export function contentCacheTags(kind: unknown): readonly string[] {
  switch (kind) {
    case "banner":
      return [PUBLIC_TAGS.banners];
    case "quickLink":
      return [PUBLIC_TAGS.quickLinks];
    case "video":
      return [PUBLIC_TAGS.videos];
    case "navDraft":
    case "nav":
      return [PUBLIC_TAGS.header];
    case "heroDraft":
    case "hero":
      return [PUBLIC_TAGS.hero];
    case "floorDraft":
      return [PUBLIC_TAGS.bricks, PUBLIC_TAGS.banners];
    case "brick":
    case "tab":
      return [PUBLIC_TAGS.bricks];
    default:
      return HOME_CONTENT_TAGS;
  }
}
