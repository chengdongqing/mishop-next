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
        rows[0]?.published != null ? nativePresentationSchema.parse(json(rows[0].published)) : null,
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
    "SELECT id,name,price,picture_url,stocks FROM product_skus WHERE product_id=? ORDER BY id" +
      (lock ? " FOR SHARE" : ""),
    [productId],
  );
  const skus: PresentationSku[] = skuRows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    price: r.price == null ? undefined : String(r.price),
    imageUrl: typeof r.picture_url === "string" ? r.picture_url : undefined,
    stock: r.stocks == null ? undefined : Number(r.stocks),
  }));
  let artworks: PresentationArtwork[] = [];
  if (artworkIds.length) {
    const [rows] = await db.execute<RowDataPacket[]>(
      "SELECT id,payload FROM customization_records WHERE collection='custom_template' AND id IN (" +
        artworkIds.map(() => "?").join(",") +
        ")" +
        (lock ? " FOR SHARE" : ""),
      artworkIds,
    );
    artworks = rows.map((r) => describeArtwork(Number(r.id), r.payload));
  }
  return { artworks, skus };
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
) {
  await db.execute(
    "UPDATE product_customization_presentation SET published=" +
      (publish ? "draft" : "NULL") +
      ",published_revision=?,published_mockup_assets=? WHERE product_id=?",
    [publish ? revision : null, publish ? JSON.stringify(assets) : null, productId],
  );
}
