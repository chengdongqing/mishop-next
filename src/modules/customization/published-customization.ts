import "server-only";
import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
import {
  nativeSourceDigest,
  projectNativePreview,
  verifySimpleNativePreview,
} from "./native-preview-projection";
import type { PodProjection } from "@/modules/pod/simple-customization-preview";
import {
  richNativeClientData,
  restrictRichNativePreview,
  verifyRichNativePreview,
  type RichNativeClientData,
} from "./native-preview-rich";
import { publicNativeMockups } from "./native-mockup-publication";
import { parsePublishedPresentation, type PublishedSkuRevision } from "./product-presentation";
import { emptyPresentation, type NativeProductPresentation } from "./product-presentation-model";
type PublicDraftRow = RowDataPacket & {
  product_id: number | string;
  name: string;
  enabled: 0 | 1;
  revision: number;
  published_revision: number | null;
  published_digest: string | null;
  published_preview: unknown;
  artwork_id: number | null;
  payload: unknown;
  published_presentation: unknown;
  presentation_revision: number | null;
  published_mockup_assets: unknown;
};
function missing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ER_NO_SUCH_TABLE";
}
function missingConfig(error: unknown) {
  return missing(error) && (error as Error).message.includes("product_customization_configs");
}
function nativePayload(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
export type NativeCustomizationOffer =
  | { required: true; available: false }
  | { required: true; available: true; kind: "simple"; projection: PodProjection }
  | { required: true; available: true; kind: "native"; data: RichNativeClientData };
/** Lightweight eligibility for the public purchase shell. No published
 * snapshot/design/resource payload is loaded until the selected SKU is opened. */
export async function nativeCustomizationStatus(productId: number) {
  try {
    const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
      "SELECT c.revision,c.published_revision,(c.published_digest IS NOT NULL) AS has_digest,(c.published_preview IS NOT NULL) AS has_frozen_preview FROM product_customization_configs c INNER JOIN products p ON p.id=c.product_id WHERE c.product_id=? AND p.enabled=1 AND c.published_revision IS NOT NULL LIMIT 1",
      [productId],
    );
    const row = rows[0];
    return {
      required: Boolean(row),
      available: Boolean(
        row &&
        row.has_digest &&
        (row.has_frozen_preview || Number(row.revision) === Number(row.published_revision)),
      ),
    };
  } catch (error) {
    if (missingConfig(error)) return { required: false, available: false };
    throw error;
  }
}
/** Absent customization storage permits ordinary storefront use. Any known
 * published config stays mandatory even when stale, invalid, or preview-only. */
export async function requiresNativeCustomization(
  productId: number,
  skuId: number,
): Promise<boolean> {
  try {
    const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
      "SELECT c.product_id FROM product_customization_configs c INNER JOIN product_skus s ON s.product_id=c.product_id WHERE c.product_id=? AND s.id=? AND s.deleted_at IS NULL AND c.published_revision IS NOT NULL LIMIT 1",
      [productId, skuId],
    );
    return rows.length > 0;
  } catch (error) {
    if (missingConfig(error)) return false;
    throw error;
  }
}
export type PublishedNativeRecord = {
  product: { id: number; name: string };
  revision: number;
  publishedRevision: number;
  current: boolean;
  draftCurrent?: boolean;
  skuScope?: PublishedSkuRevision[];
  designs: { id: number; payload: unknown }[];
  preview: unknown;
  presentation: NativeProductPresentation;
  mockupAssets: unknown;
};
/** Server-only. Never send raw designs/manifest from this record to the buyer. */
export async function readPublishedNativeRecord(
  productId: number,
  compareDraft = false,
): Promise<PublishedNativeRecord | null> {
  const db = getDatabase().$client;
  const select = (withPresentation: boolean) =>
    "SELECT p.id AS product_id,p.name,p.enabled,c.revision,c.published_revision,c.published_digest,c.published_preview,d.artwork_id,r.payload," +
    (withPresentation
      ? "s.published AS published_presentation,s.published_revision AS presentation_revision,s.published_mockup_assets"
      : "NULL AS published_presentation,NULL AS presentation_revision,NULL AS published_mockup_assets") +
    " FROM product_customization_configs c INNER JOIN products p ON p.id=c.product_id" +
    (withPresentation
      ? " LEFT JOIN product_customization_presentation s ON s.product_id=c.product_id"
      : "") +
    " LEFT JOIN product_customization_designs d ON d.product_id=c.product_id AND " +
    (compareDraft ? "TRUE" : "c.published_preview IS NULL") +
    " LEFT JOIN customization_records r ON r.collection=d.collection AND r.id=d.artwork_id WHERE c.product_id=? AND c.published_revision IS NOT NULL ORDER BY d.position";
  try {
    let rows: PublicDraftRow[];
    try {
      [rows] = await db.execute<PublicDraftRow[]>(select(true), [productId]);
    } catch (error) {
      if (
        !missing(error) ||
        !(error as Error).message.includes("product_customization_presentation")
      )
        throw error;
      [rows] = await db.execute<PublicDraftRow[]>(select(false), [productId]);
    }
    const first = rows[0];
    if (!first || first.published_revision === null) return null;
    const liveProduct = { id: Number(first.product_id), name: first.name };
    const designs = rows.flatMap((row) =>
      row.artwork_id === null
        ? []
        : [{ id: Number(row.artwork_id), payload: nativePayload(row.payload) }],
    );
    const hasFrozen = first.published_preview !== null;
    const preview = nativePayload(first.published_preview);
    const frozenProduct =
      preview && typeof preview === "object"
        ? (preview as { product?: { id?: unknown; name?: unknown } }).product
        : undefined;
    const product = {
      id: liveProduct.id,
      name:
        frozenProduct?.id === liveProduct.id && typeof frozenProduct.name === "string"
          ? frozenProduct.name
          : liveProduct.name,
    };
    const draftCurrent =
      first.revision === first.published_revision &&
      ((!compareDraft && hasFrozen) ||
        nativeSourceDigest(liveProduct, designs) === first.published_digest);
    let presentation = emptyPresentation(),
      skuScope: PublishedSkuRevision[] | undefined;
    let validPresentation =
      first.presentation_revision === null && first.published_presentation == null;
    if (
      first.presentation_revision === first.published_revision &&
      first.published_presentation != null
    ) {
      try {
        ({ presentation, skuScope } = parsePublishedPresentation(first.published_presentation));
        validPresentation = true;
      } catch {
        validPresentation = false;
      }
    }
    const current = Boolean(
      first.enabled &&
      first.published_digest &&
      validPresentation &&
      (hasFrozen ? preview !== null : draftCurrent),
    );
    return {
      product,
      revision: first.revision,
      publishedRevision: first.published_revision,
      current,
      draftCurrent,
      skuScope,
      designs: hasFrozen ? [] : designs,
      preview,
      presentation,
      mockupAssets: nativePayload(first.published_mockup_assets) ?? [],
    };
  } catch (error) {
    if (!missing(error)) throw error;
    // A partial installation must not downgrade a known customization offer.
    try {
      const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT product_id FROM product_customization_configs WHERE product_id=? AND published_revision IS NOT NULL",
        [productId],
      );
      if (rows.length) throw Error("Published customization data unavailable");
      return null;
    } catch (inner) {
      if (missingConfig(inner)) return null;
      throw inner;
    }
  }
}
/** Rows without complete SKU-version evidence may display a valid frozen
 * design in preview, but formal claims require explicit
 * frozen SKU membership and unchanged initial attribute version. */
export function publishedSkuMatches(
  record: Pick<PublishedNativeRecord, "skuScope" | "presentation">,
  skuId: number,
  attributeRevision: number,
  requireLegacyProof = false,
) {
  if (
    !Number.isSafeInteger(skuId) ||
    skuId <= 0 ||
    !Number.isSafeInteger(attributeRevision) ||
    attributeRevision <= 0
  )
    return false;
  if (record.skuScope !== undefined)
    return record.skuScope.some(
      (s) => s.skuId === skuId && s.attributeRevision === attributeRevision,
    );
  if (attributeRevision !== 1) return false;
  if (!requireLegacyProof) return true;
  return (
    record.presentation.skuRules.some((r) => r.skuId === skuId) ||
    record.presentation.regions.some((r) => r.skuId === skuId) ||
    record.presentation.mockups.some((m) => m.skuIds.includes(skuId))
  );
}
export async function readPublishedNativeSku(
  record: PublishedNativeRecord,
  skuId: number,
  requireLegacyProof = false,
) {
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    "SELECT s.id,s.attribute_revision FROM product_skus s INNER JOIN products p ON p.id=s.product_id WHERE s.product_id=? AND s.id=? AND s.deleted_at IS NULL AND p.enabled=1",
    [record.product.id, skuId],
  );
  return Boolean(
    rows[0] &&
    publishedSkuMatches(record, skuId, Number(rows[0].attribute_revision), requireLegacyProof),
  );
}
/** Restrict source associations to the currently visible catalog variant's exact URLs.
 * Published mockup media itself is always served through the signed public asset path. */
async function publicGallerySources(record: PublishedNativeRecord, skuId: number) {
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    "SELECT s.picture_url,s.gallery,p.picture_url AS product_picture FROM product_skus s INNER JOIN products p ON p.id=s.product_id WHERE s.product_id=? AND s.id=? AND s.deleted_at IS NULL AND p.enabled=1",
    [record.product.id, skuId],
  );
  const row = rows[0];
  if (!row) return {};
  const gallery = nativePayload(row.gallery);
  const catalog = new Set([
    row.picture_url,
    row.product_picture,
    ...(Array.isArray(gallery) ? gallery : []),
  ]);
  return Object.fromEntries(
    record.presentation.mockups.flatMap((model) => {
      if (model.skuIds.length && !model.skuIds.includes(skuId)) return [];
      const source =
        (model as typeof model & { catalogSourceUrl?: string }).catalogSourceUrl ?? model.imageUrl;
      return catalog.has(source) ? [[model.id, source]] : [];
    }),
  );
}
export async function nativeCustomizationOffer(
  productId: number,
  skuId?: number,
): Promise<NativeCustomizationOffer | null> {
  const record = await readPublishedNativeRecord(productId);
  if (!record) return null;
  if (!record.current || (skuId !== undefined && !(await readPublishedNativeSku(record, skuId))))
    return { required: true, available: false };
  if (record.preview !== null) {
    const simple = verifySimpleNativePreview(record.preview, productId);
    if (simple)
      return record.presentation.display.formMode === "inline"
        ? { required: true, available: true, kind: "simple", projection: simple }
        : { required: true, available: false };
    const snapshot = verifyRichNativePreview(record.preview);
    if (
      !snapshot ||
      snapshot.product.id !== record.product.id ||
      snapshot.product.name !== record.product.name
    )
      return { required: true, available: false };
    const choices =
      skuId === undefined
        ? undefined
        : record.presentation.skuRules.find((r) => r.skuId === skuId)?.designs;
    const view = choices ? restrictRichNativePreview(snapshot, choices) : snapshot;
    return {
      required: true,
      available: true,
      kind: "native",
      data: {
        ...richNativeClientData(view, record.publishedRevision),
        display: record.presentation.display,
        galleryOrder: record.presentation.galleryOrder,
        hiddenCatalogImages: record.presentation.hiddenCatalogImages,
        mockupCatalogSources:
          skuId === undefined ? undefined : await publicGallerySources(record, skuId),
        mockups:
          skuId === undefined
            ? []
            : publicNativeMockups(
                record.presentation.mockups,
                record.mockupAssets,
                record.product.id,
                record.publishedRevision,
                skuId,
              ),
      },
    };
  }

  if (record.presentation.display.formMode !== "inline")
    return { required: true, available: false };
  const projected = projectNativePreview(record.product, record.designs);
  return projected.ok
    ? { required: true, available: true, kind: "simple", projection: projected.projection }
    : { required: true, available: false };
}
