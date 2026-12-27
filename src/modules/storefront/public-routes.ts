import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { products, productCategories } from "@/lib/schema";
import { and, desc, eq } from "drizzle-orm";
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
export async function registeredProductParams() {
  const rows = await getDatabase()
    .select({ id: products.id, slug: products.slug })
    .from(products)
    .where(
      and(
        eq(products.enabled, true),
        eq(products.detailMode, "dynamic"),
        eq(products.detailTemplate, "legacy-ultra"),
      ),
    )
    .orderBy(desc(products.sales), products.id)
    .limit(3);
  return rows.map((row) => ({ id: row.slug ?? String(row.id) }));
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
  policy: "timed" | "on-demand" = "timed",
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
  return row ? findProductIntroduction(row.id, policy) : null;
}
export async function categoryRoute(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const rows = await getDatabase()
    .select({
      id: productCategories.id,
      parentId: productCategories.parentId,
      name: productCategories.name,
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
  return { selected, rootId: root.id };
}
