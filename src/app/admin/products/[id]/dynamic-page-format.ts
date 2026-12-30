"use server";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { formatDynamicText, type DynamicCodeLanguage } from "@/modules/admin/dynamic-page/format";
export async function formatDynamicPage(language: DynamicCodeLanguage, source: string) {
  const reader = await requireCatalogReader("/admin/products/dynamic-details");
  if (!reader.canReadCatalog || !reader.canEditCatalog)
    return { ok: false as const, error: "Forbidden" };
  return formatDynamicText(language, source);
}
