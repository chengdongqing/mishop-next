import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { dynamicProductPageBindings as bindings, products, productCategories } from "@/lib/schema";
import { and, desc, eq, like } from "drizzle-orm";
import type { Locale } from "@/types/common";
import { localizedContent } from "@/i18n/localized-content";
import { validDynamicTabSlug } from "@/modules/products/dynamic-tab-route";
import { findProductIntroduction } from "@/modules/products/read";

export async function hotProductParams() {
  const rows = await getDatabase()
    .select({ id: products.id, slug: products.slug })
    .from(products)
    .where(eq(products.enabled, true))
    .orderBy(desc(products.sales), products.id)
    .limit(3);
  return rows.map((row) => ({ id: row.slug ?? String(row.id) }));
}
const dynamicProducts = and(
  eq(products.enabled, true),
  eq(products.detailMode, "dynamic"),
  like(products.detailTemplate, "dynamic:%"),
);
export async function registeredProductParams() {
  const rows = await getDatabase()
    .select({ id: products.id, slug: products.slug })
    .from(products)
    .where(dynamicProducts);
  return rows.map((row) => ({ id: row.slug ?? String(row.id) }));
}

export async function registeredTabParams() {
  const rows = await getDatabase()
    .select({ id: products.id, slug: products.slug, tab: bindings.slot })
    .from(products)
    .innerJoin(bindings, eq(bindings.productId, products.id))
    .where(dynamicProducts);
  return rows
    .filter(({ tab }) => validDynamicTabSlug(tab) && tab !== "overview" && tab !== "specs")
    .map(({ id, slug, tab }) => ({ id: slug ?? String(id), tab }));
}
export async function rootCategoryParams() {
  const rows = await getDatabase()
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(eq(productCategories.parentId, 0))
    .orderBy(productCategories.sortNo, productCategories.id)
    .limit(3);
  return rows.map((row) => ({ id: String(row.id) }));
}
export async function publicIntroductionByPath(
  path: string,
  policy: "tagged" | "on-demand" = "tagged",
  locale: Locale = "zh-CN",
) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(path)) return null;
  const numeric = /^\d+$/.test(path);
  if (numeric && (!Number.isSafeInteger(Number(path)) || Number(path) < 1)) return null;
  const [row] = await getDatabase()
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.enabled, true),
        numeric ? eq(products.id, Number(path)) : eq(products.slug, path),
      ),
    )
    .limit(1);
  return row ? findProductIntroduction(row.id, policy, locale) : null;
}
export async function categoryRoute(id: number, locale: Locale = "zh-CN") {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const rows = await getDatabase()
    .select({
      id: productCategories.id,
      parentId: productCategories.parentId,
      name: productCategories.name,
      translations: productCategories.translations,
    })
    .from(productCategories);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const selected = byId.get(id);
  if (!selected) return null;
  let root = selected;
  const seen = new Set<number>();
  while (root.parentId) {
    if (seen.has(root.id)) return null;
    seen.add(root.id);
    const parent = byId.get(root.parentId);
    if (!parent) return null;
    root = parent;
  }
  return {
    selected: {
      id: selected.id,
      parentId: selected.parentId,
      name: localizedContent(selected.name, selected.translations, "name", locale),
    },
    rootId: root.id,
  };
}
