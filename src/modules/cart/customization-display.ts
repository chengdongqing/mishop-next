import "server-only";
import { createHash } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import type { getDatabase } from "@/infrastructure/database";
import type { CartProduct } from "@/types/product";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import {
  hasNativeLocalTest,
  parseNativeLocalTest,
} from "@/modules/customization/native-local-test";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import {
  parsePublishedPresentation,
  type PublishedSkuRevision,
} from "@/modules/customization/product-presentation";
import { presentationDigest } from "@/modules/customization/product-presentation-digest";
import { isNativeCustomization, snapshotIdentity } from "./customization";
import { matchesNativePublicationBinding, type PublicationRow } from "./native-publication-guard";

const unavailable = "个性化结算暂未开放，请取消选择或删除";
const invalid = "个性化配置已损坏，请删除后重新设计";
const changed = "个性化设计版本已更新，请刷新重试";
const readFailed = "暂无法核对个性化设计版本，请刷新重试";
type Metadata = RowDataPacket &
  PublicationRow & {
    enabled: number;
    presentation: unknown;
    presentation_revision: number | null;
  };

function intact(line: CartProduct) {
  const snapshot = line.customization;
  const p = snapshot?.production;
  // readCart already schema-checks the stored snapshot and authoritative SKU.
  // Check the immutable hash and host relationship before displaying it.
  return !!(
    snapshot &&
    p &&
    p.version === 1 &&
    p.hostProductId === line.productId &&
    p.hostSkuId === line.skuId &&
    snapshot.campaignId === line.productId &&
    snapshot.podProductId === line.productId &&
    createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex") === line.lineKey
  );
}

/** Cheap, read-only cart presentation check. Never creates checkout approval;
 * approveCartCustomization still fully validates selection, fees, source
 * ownership/integrity, print planning, and createOrder rechecks locked metadata. */
export async function cartCustomizationDisplayIssues(
  db: Pick<ReturnType<typeof getDatabase>, "$client">,
  lines: readonly CartProduct[],
) {
  const issues = new Map<CartProduct, string>();
  const config = nativeCheckoutConfig();
  const pending: CartProduct[] = [];
  for (const line of lines) {
    if (!line.lineKey) continue;
    if (line.customizationIssue) issues.set(line, line.customizationIssue);
    else if (!isNativeCustomization(line.customization) || !config) issues.set(line, unavailable);
    else if (!intact(line)) issues.set(line, invalid);
    else if (
      hasNativeLocalTest(line.customization) &&
      (config.mode !== "local_development" ||
        !parseNativeLocalTest(line.customization?.production?.localTest))
    )
      issues.set(line, unavailable);
    else if (line.attributeIssue || !line.customization?.production?.publication)
      issues.set(line, changed);
    else pending.push(line);
  }
  if (!pending.length) return issues;
  const ids = [...new Set(pending.map((line) => line.productId))];
  const byProduct = new Map<number, Metadata>();
  try {
    for (let i = 0; i < ids.length; i += 200) {
      const batch = ids.slice(i, i + 200);
      const placeholders = batch.map(() => "?").join(",");
      const [rows] = await db.$client.execute<Metadata[]>(
        `SELECT c.product_id,c.revision,c.published_revision,c.published_digest,
         JSON_UNQUOTE(JSON_EXTRACT(c.published_preview,'$.digest')) AS preview_digest,
         p.enabled,s.published AS presentation,s.published_revision AS presentation_revision
         FROM product_customization_configs c JOIN products p ON p.id=c.product_id
         LEFT JOIN product_customization_presentation s ON s.product_id=c.product_id
         WHERE c.product_id IN (${placeholders})`,
        batch,
      );
      for (const row of rows) byProduct.set(Number(row.product_id), row);
    }
  } catch {
    for (const line of pending) issues.set(line, readFailed);
    return issues;
  }
  // Parse the small presentation and hash only once per distinct product.
  const settingsByProduct = new Map<
    number,
    {
      presentation: ReturnType<typeof emptyPresentation>;
      skuScope?: PublishedSkuRevision[];
      revision: number | null;
      digest: string;
    }
  >();
  for (const [id, row] of byProduct) {
    if (Number(row.enabled) !== 1 || row.published_revision == null) continue;
    try {
      const settings =
        row.presentation == null
          ? { presentation: emptyPresentation() }
          : parsePublishedPresentation(row.presentation);
      if (
        row.presentation == null
          ? row.presentation_revision !== null
          : row.presentation_revision == null ||
            Number(row.presentation_revision) !== Number(row.published_revision)
      )
        continue;
      settingsByProduct.set(id, {
        ...settings,
        revision: row.presentation_revision,
        digest: presentationDigest(settings.presentation),
      });
    } catch {
      // A malformed publication cannot claim current availability.
    }
  }
  for (const line of pending) {
    const row = byProduct.get(line.productId);
    const settings = settingsByProduct.get(line.productId);
    if (
      !row ||
      !settings ||
      !matchesNativePublicationBinding(row, settings, line, config?.mode !== "isolated_fixture")
    )
      issues.set(line, changed);
  }
  return issues;
}
