import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { dynamicProductPageBindings as bindings } from "@/lib/schema";
import type { Database, Transaction } from "@/infrastructure/database";
import { configuredDynamicTabs } from "./dynamic-tabs";
import { dynamicTemplateId } from "./presentation";
/** Publish-only rows: the __draft selector never affects storefront. */
export async function readProductDynamicTabs(
  db: Database | Transaction,
  id: number,
  template?: string | null,
  lock = false,
) {
  if (!dynamicTemplateId(template)) return [];
  const q = db
    .select({
      slug: bindings.slot,
      label: bindings.label,
      translations: bindings.translations,
      pageId: bindings.pageId,
    })
    .from(bindings)
    .where(and(eq(bindings.productId, id), ne(bindings.slot, "__draft")))
    .orderBy(bindings.sortNo, bindings.slot);
  const rows = lock ? await q.for("update") : await q;
  return configuredDynamicTabs(
    template,
    rows.map(({ translations, ...tab }) => (translations ? { ...tab, translations } : tab)),
  );
}
