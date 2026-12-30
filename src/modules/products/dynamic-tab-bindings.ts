import { eq, inArray, sql } from "drizzle-orm";
import { dynamicProductPageBindings as bindings, dynamicProductPages as pages } from "@/lib/schema";
import type { Transaction } from "@/infrastructure/database";
import type { DynamicProductTab } from "@/types/product";
import { dynamicTabsInput } from "./dynamic-tabs";
/** Shared transaction helper; caller owns the product row lock and permission.
 * No mutation if any selected page is unavailable. Empty removes associations
 * only, never library content. */
export async function replaceProductDynamicTabs(
  tx: Transaction,
  productId: number,
  tabs: DynamicProductTab[],
  actor: number,
) {
  const parsed = dynamicTabsInput.safeParse(tabs);
  if (!parsed.success) return false;
  if (parsed.data.length) {
    const ids = [...new Set(parsed.data.map((tab) => tab.pageId))];
    const usable = await tx
      .select({ id: pages.id, available: sql<number>`${pages.publishedData} IS NOT NULL` })
      .from(pages)
      .where(inArray(pages.id, ids))
      .for("share");
    if (usable.length !== ids.length || usable.some((page) => !Number(page.available)))
      return false;
  }
  // Retain translations of matching slots when the submitted input omits them.
  const prior = await tx
    .select({ slot: bindings.slot, translations: bindings.translations })
    .from(bindings)
    .where(eq(bindings.productId, productId));
  await tx.delete(bindings).where(eq(bindings.productId, productId));
  if (parsed.data.length)
    await tx.insert(bindings).values(
      parsed.data.map((tab, sortNo) => ({
        productId,
        slot: tab.slug,
        label: tab.label,
        translations:
          tab.translations ?? prior.find((old) => old.slot === tab.slug)?.translations ?? null,
        sortNo,
        pageId: tab.pageId,
        updatedBy: actor,
      })),
    );
  return true;
}
