import "server-only";
import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
import { nativeSourceDigest, projectNativePreview } from "./native-preview-projection";
import type { PodProjection } from "@/modules/pod/adapter";
import {
  richNativeClientData,
  restrictRichNativePreview,
  verifyRichNativePreview,
  type RichNativeClientData,
} from "./native-preview-rich";
import { publicNativeMockups } from "./native-mockup-publication";
import { loadPresentation } from "./product-presentation";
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
};
function missing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ER_NO_SUCH_TABLE";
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
/** Missing, unapplied migration keeps old ordinary storefront usable. Any known
 * published config stays mandatory even when stale, invalid, or preview-only. */
export async function requiresNativeCustomization(
  productId: number,
  skuId: number,
): Promise<boolean> {
  try {
    const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
      "SELECT c.product_id FROM product_customization_configs c INNER JOIN product_skus s ON s.product_id=c.product_id WHERE c.product_id=? AND s.id=? AND c.published_revision IS NOT NULL LIMIT 1",
      [productId, skuId],
    );
    return rows.length > 0;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}
export type PublishedNativeRecord = {
  product: { id: number; name: string };
  revision: number;
  publishedRevision: number;
  current: boolean;
  designs: { id: number; payload: unknown }[];
  preview: unknown;
  presentation: NativeProductPresentation;
  mockupAssets: unknown;
};
/** Server-only. Never send raw designs/manifest from this record to the buyer. */
export async function readPublishedNativeRecord(
  productId: number,
): Promise<PublishedNativeRecord | null> {
  try {
    const [rows] = await getDatabase().$client.execute<PublicDraftRow[]>(
      "SELECT p.id AS product_id,p.name,p.enabled,c.revision,c.published_revision,c.published_digest,c.published_preview,d.artwork_id,r.payload FROM product_customization_configs c INNER JOIN products p ON p.id=c.product_id LEFT JOIN product_customization_designs d ON d.product_id=c.product_id LEFT JOIN customization_records r ON r.collection=d.collection AND r.id=d.artwork_id WHERE c.product_id=? AND c.published_revision IS NOT NULL ORDER BY d.position",
      [productId],
    );
    const first = rows[0];
    if (!first || first.published_revision === null) return null;
    const product = { id: Number(first.product_id), name: first.name };
    const designs = rows.flatMap((row) =>
      row.artwork_id === null
        ? []
        : [{ id: Number(row.artwork_id), payload: nativePayload(row.payload) }],
    );
    const settings = await loadPresentation(getDatabase().$client, productId);
    const current = Boolean(
      first.enabled &&
      first.published_revision === first.revision &&
      first.published_digest &&
      nativeSourceDigest(product, designs) === first.published_digest &&
      (settings.publishedRevision === null ||
        settings.publishedRevision === first.published_revision),
    );
    return {
      product,
      revision: first.revision,
      publishedRevision: first.published_revision,
      current,
      designs,
      preview: nativePayload(first.published_preview),
      presentation: settings.published ?? emptyPresentation(),
      mockupAssets: settings.mockupAssets,
    };
  } catch (error) {
    if (!missing(error)) throw error;
    // Only absent config table is backward-compatible. A partial installation
    // with published configuration must not turn customized goods into ordinary ones.
    try {
      const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
        "SELECT product_id FROM product_customization_configs WHERE product_id=? AND published_revision IS NOT NULL",
        [productId],
      );
      if (rows.length) throw new Error("Published customization data unavailable");
      return null;
    } catch (inner) {
      if (missing(inner)) return null;
      throw inner;
    }
  }
}
export async function nativeCustomizationOffer(
  productId: number,
  skuId?: number,
): Promise<NativeCustomizationOffer | null> {
  const record = await readPublishedNativeRecord(productId);
  if (!record) return null;
  if (!record.current) return { required: true, available: false };
  if (record.preview !== null) {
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
