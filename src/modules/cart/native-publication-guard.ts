import { isMissingMysqlTable } from "@/infrastructure/mysql-errors";
import type { Transaction } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import type { CustomizationSnapshot } from "@/types/customization";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import {
  parsePublishedPresentation,
  type PublishedSkuRevision,
} from "@/modules/customization/product-presentation";
import { publishedSkuMatches } from "@/modules/customization/published-customization";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import {
  hasNativeLocalTest,
  parseNativeLocalTest,
} from "@/modules/customization/native-local-test";
import {
  parseNativeOrderPublication,
  presentationDigest,
} from "@/modules/customization/product-presentation-digest";
import { nativeSourceDigest } from "@/modules/customization/native-preview-projection";
import { isNativeCustomization } from "./customization";
import { CartError } from "./rules";

/** Publication/design writers lock meta first then host product. Order
 * transactions obtain a shared meta lock first (ordinary orders can coexist),
 * preventing artwork/config updates during a native commit. */
export async function lockNativePublicationMeta(tx: Transaction) {
  try {
    const [rows] = await tx.execute(
      sql`SELECT next_id FROM customization_meta WHERE id=1 FOR SHARE`,
    );
    return Array.isArray(rows) && rows.length === 1;
  } catch (error) {
    if (isMissingMysqlTable(error)) return false;
    throw error;
  }
}
type OrderPublicationLine = {
  productId: number;
  skuId?: number;
  attributeRevision?: number | null;
  lineKey?: string | null;
  customization?: CustomizationSnapshot | null;
};
export type PublicationRow = {
  product_id: number;
  revision: number;
  published_revision: number | null;
  published_digest: string | null;
  preview_digest: string | null;
};
type ArtworkRow = { artwork_id: number; payload: unknown };

/** Shared exact frozen binding check. Display can use a current metadata
 * read; transactional callers still lock publication and catalog first. */
export function matchesNativePublicationBinding(
  config: PublicationRow,
  settings: {
    presentation: ReturnType<typeof emptyPresentation>;
    skuScope?: PublishedSkuRevision[];
    revision: number | null;
    digest: string;
  },
  line: OrderPublicationLine,
  requireLegacyProof: boolean,
) {
  const binding = parseNativeOrderPublication(line.customization?.production?.publication);
  return Boolean(
    binding &&
    config.published_digest &&
    config.preview_digest &&
    publishedSkuMatches(
      settings,
      line.skuId ?? 0,
      line.attributeRevision ?? 1,
      requireLegacyProof,
    ) &&
    binding.sourceArtifactDigest === config.preview_digest &&
    binding.revision === config.published_revision &&
    binding.presentationDigest === settings.digest &&
    (settings.revision === null || settings.revision === config.published_revision),
  );
}
/** Run while host product rows are held FOR SHARE and meta lock acquired.
 * Draft-only configs do not change ordinary product buying semantics. Published
 * config always requires a current native selection. */
export async function assertNativePublication(
  tx: Transaction,
  metaLocked: boolean,
  products: readonly { id: number; name: string }[],
  lines: readonly OrderPublicationLine[],
) {
  const ids = [...new Set(lines.map((line) => line.productId))].sort((a, b) => a - b);
  if (!ids.length) return;
  let configs: PublicationRow[];
  try {
    const [rows] =
      await tx.execute(sql`SELECT product_id,revision,published_revision,published_digest,
    JSON_UNQUOTE(JSON_EXTRACT(published_preview,'$.digest')) AS preview_digest
    FROM product_customization_configs WHERE product_id IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`,`,
    )}) FOR SHARE`);
    configs = rows as unknown as PublicationRow[];
  } catch (error) {
    if (
      isMissingMysqlTable(error) &&
      !lines.some((line) => isNativeCustomization(line.customization))
    )
      return;
    throw error;
  }
  const byProduct = new Map(configs.map((config) => [Number(config.product_id), config]));
  for (const id of ids) {
    const config = byProduct.get(id);
    const nativeLines = lines.filter((line) => line.productId === id);
    const custom = nativeLines.filter((line) => isNativeCustomization(line.customization));
    if (config?.published_revision == null) {
      if (custom.length) throw new CartError("商品定制已取消发布，请重新设计");
      continue;
    }
    if (
      !metaLocked ||
      nativeLines.some((line) => !isNativeCustomization(line.customization) || !line.lineKey)
    )
      throw new CartError("该商品需要先完成个性化设计");
    if (!config.published_digest || !config.preview_digest)
      throw new CartError("个性化设计已更新，请重新设计");
    const hasPublication = custom.some((line) => !!line.customization?.production?.publication);
    // Older snapshots without the exact published artifact/presentation binding
    // still require their original source-version proof. Modern frozen lines
    // ignore unpublished edits and compare only the locked publication below.
    if (!hasPublication && config.revision !== config.published_revision)
      throw new CartError("个性化设计已更新，请重新设计");
    let expectedPresentation = emptyPresentation();
    let settingsRevision: number | null = null;
    let skuScope: PublishedSkuRevision[] | undefined;
    if (hasPublication) {
      try {
        const [rows] = await tx.execute(
          sql`SELECT published,published_revision FROM product_customization_presentation WHERE product_id=${id} FOR SHARE`,
        );
        const row = (
          rows as unknown as { published: unknown; published_revision: number | null }[]
        )[0];
        if (row?.published != null) {
          const parsed = parsePublishedPresentation(row.published);
          expectedPresentation = parsed.presentation;
          skuScope = parsed.skuScope;
          settingsRevision = Number(row.published_revision);
        }
      } catch (e) {
        if (!isMissingMysqlTable(e)) throw e;
      }
    }
    for (const line of custom) {
      if (
        hasNativeLocalTest(line.customization) &&
        (nativeCheckoutConfig()?.mode !== "local_development" ||
          !parseNativeLocalTest(line.customization?.production?.localTest))
      )
        throw new CartError("本地模拟定制订单不能用于正式交易");
      const p = line.customization!.production!,
        published = p.publication;
      if (published !== undefined) {
        if (
          !matchesNativePublicationBinding(
            config,
            {
              presentation: expectedPresentation,
              skuScope,
              revision: settingsRevision,
              digest: presentationDigest(expectedPresentation),
            },
            line,
            nativeCheckoutConfig()?.mode !== "isolated_fixture",
          )
        )
          throw new CartError("个性化设计已更新，请重新设计");
      } else if (hasPublication || line.customization!.designRevision !== config.preview_digest)
        throw new CartError("个性化设计已更新，请重新设计");
    }
    const product = products.find((p) => p.id === id);
    if (!product) throw new CartError("商品不存在");
    if (hasPublication) continue;
    const [rows] = await tx.execute(
      sql`SELECT d.artwork_id,r.payload FROM product_customization_designs d INNER JOIN customization_records r ON r.collection=d.collection AND r.id=d.artwork_id WHERE d.product_id=${id} ORDER BY d.position FOR SHARE`,
    );
    const designs = (rows as unknown as ArtworkRow[]).map((row) => ({
      id: Number(row.artwork_id),
      payload: typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload,
    }));
    if (
      !designs.length ||
      nativeSourceDigest({ id, name: product.name }, designs) !== config.published_digest
    )
      throw new CartError("个性化设计已更新，请重新设计");
  }
}
