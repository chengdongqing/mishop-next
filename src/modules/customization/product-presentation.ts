import "server-only";
import type { NativeMockupAsset } from "./native-mockup-publication";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import {
  emptyPresentation,
  nativePresentationSchema,
  type NativeProductPresentation,
  type PresentationArtwork,
  type PresentationSku,
} from "./product-presentation-model";
type Queryer = Pool | PoolConnection;
const record = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
function json(x: unknown) {
  return typeof x === "string" ? JSON.parse(x) : x;
}
function missing(e: unknown) {
  return e instanceof Error && "code" in e && e.code === "ER_NO_SUCH_TABLE";
}
/** Publication-only SKU evidence. This metadata cannot be submitted through
 * the draft schema and is generated from the host's locked SKU rows. */
export type PublishedSkuRevision = { skuId: number; attributeRevision: number };
export function parsePublishedPresentation(raw: unknown) {
  const value = record(json(raw));
  const { publishedSkuRevisions, ...presentation } = value;
  let skuScope: PublishedSkuRevision[] | undefined;
  if (publishedSkuRevisions !== undefined) {
    if (!Array.isArray(publishedSkuRevisions) || publishedSkuRevisions.length > 250)
      throw Error("Invalid published SKU scope");
    const seen = new Set<number>();
    skuScope = publishedSkuRevisions.map((item) => {
      const row = record(item),
        skuId = row.skuId,
        attributeRevision = row.attributeRevision;
      if (
        Object.keys(row).sort().join(",") !== "attributeRevision,skuId" ||
        typeof skuId !== "number" ||
        !Number.isSafeInteger(skuId) ||
        skuId <= 0 ||
        seen.has(skuId) ||
        typeof attributeRevision !== "number" ||
        !Number.isSafeInteger(attributeRevision) ||
        attributeRevision <= 0
      )
        throw Error("Invalid published SKU scope");
      seen.add(skuId);
      return { skuId, attributeRevision };
    });
  }
  return { presentation: nativePresentationSchema.parse(presentation), skuScope };
}
export async function loadPresentation(db: Queryer, productId: number, lock = false) {
  try {
    const [rows] = await db.execute<RowDataPacket[]>(
      "SELECT draft,published,published_revision,published_mockup_assets FROM product_customization_presentation WHERE product_id=?" +
        (lock ? " FOR UPDATE" : ""),
      [productId],
    );
    return {
      available: true,
      mockupAssets:
        rows[0]?.published_mockup_assets == null ? [] : json(rows[0].published_mockup_assets),
      publishedRevision:
        rows[0]?.published_revision == null ? null : Number(rows[0].published_revision),
      draft: rows[0] ? nativePresentationSchema.parse(json(rows[0].draft)) : emptyPresentation(),
      published:
        rows[0]?.published != null
          ? parsePublishedPresentation(rows[0].published).presentation
          : null,
    };
  } catch (e) {
    if (!missing(e)) throw e;
    return {
      available: false,
      mockupAssets: [],
      draft: emptyPresentation(),
      published: null,
      publishedRevision: null,
    };
  }
}
export function describeArtwork(id: number, payload: unknown): PresentationArtwork {
  const r = record(json(payload));
  return {
    id,
    name: typeof r.name === "string" ? r.name : "#" + id,
    previewUrl:
      typeof r.preview_image === "string" &&
      /^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(r.preview_image)
        ? r.preview_image
        : undefined,
    width: Number(r.width),
    height: Number(r.high ?? r.height),
    templates: (Array.isArray(r.templates) ? r.templates : []).flatMap((item) => {
      const t = record(item),
        tid = Number(t.tid ?? t.id);
      return Number.isSafeInteger(tid) && tid > 0
        ? [
            {
              id: tid,
              name:
                typeof t.name === "string"
                  ? t.name
                  : typeof t.template_name === "string"
                    ? t.template_name
                    : "#" + tid,
            },
          ]
        : [];
    }),
  };
}
export async function loadPresentationOptions(
  db: Queryer,
  productId: number,
  artworkIds: number[],
  lock = false,
) {
  const [skuRows] = await db.execute<RowDataPacket[]>(
    "SELECT id,name,price,picture_url,stocks,attributes,gallery,attribute_revision FROM product_skus WHERE product_id=? AND deleted_at IS NULL ORDER BY id" +
      (lock ? " FOR SHARE" : ""),
    [productId],
  );
  const skus: PresentationSku[] = skuRows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    price: r.price == null ? undefined : String(r.price),
    imageUrl: typeof r.picture_url === "string" ? r.picture_url : undefined,
    stock: r.stocks == null ? undefined : Number(r.stocks),
    attributeRevision: Number(r.attribute_revision),
    galleryUrls: (() => {
      try {
        const value: unknown = json(r.gallery);
        return Array.isArray(value)
          ? value.filter((url): url is string => typeof url === "string" && Boolean(url))
          : [];
      } catch {
        return [];
      }
    })(),
    attributes: (() => {
      try {
        const raw: unknown = json(r.attributes);
        return Array.isArray(raw)
          ? raw.flatMap((v: unknown) => {
              const obj = record(v);
              return typeof obj.name === "string" && typeof obj.value === "string"
                ? [{ name: obj.name, value: obj.value }]
                : [];
            })
          : [];
      } catch {
        return [];
      }
    })(),
  }));
  return { artworks: await loadPresentationArtworks(db, artworkIds, lock), skus };
}

/** Authoritative designs, independent of whether this product's draft linkage is saved. */
export async function loadPresentationArtworks(
  db: Queryer,
  artworkIds: number[],
  lock = false,
): Promise<PresentationArtwork[]> {
  if (!artworkIds.length) return [];
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT id,payload FROM customization_records WHERE collection='custom_template' AND id IN (" +
      artworkIds.map(() => "?").join(",") +
      ")" +
      (lock ? " FOR SHARE" : ""),
    artworkIds,
  );
  const byId = new Map(rows.map((r) => [Number(r.id), describeArtwork(Number(r.id), r.payload)]));
  return artworkIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

export async function storePresentation(
  db: PoolConnection,
  productId: number,
  settings: NativeProductPresentation,
) {
  await db.execute(
    "INSERT INTO product_customization_presentation(product_id,draft,published) VALUES(?,?,NULL) ON DUPLICATE KEY UPDATE draft=VALUES(draft)",
    [productId, JSON.stringify(settings)],
  );
}
export async function publishPresentation(
  db: PoolConnection,
  productId: number,
  publish: boolean,
  revision: number,
  assets: NativeMockupAsset[] = [],
  frozen?: { presentation: NativeProductPresentation; skuScope: PublishedSkuRevision[] },
) {
  if (publish) {
    if (!frozen) throw Error("Missing locked publication scope");
    const published = { ...frozen.presentation, publishedSkuRevisions: frozen.skuScope };
    parsePublishedPresentation(published);
    await db.execute(
      "INSERT INTO product_customization_presentation(product_id,draft,published,published_revision,published_mockup_assets) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE published=VALUES(published),published_revision=VALUES(published_revision),published_mockup_assets=VALUES(published_mockup_assets)",
      [
        productId,
        JSON.stringify(frozen.presentation),
        JSON.stringify(published),
        revision,
        JSON.stringify(assets),
      ],
    );
  } else {
    await db.execute(
      "UPDATE product_customization_presentation SET published=NULL,published_revision=NULL,published_mockup_assets=NULL WHERE product_id=?",
      [productId],
    );
  }
}
