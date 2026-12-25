import { permissionFields } from "./permission-fields";
import { categoryDescendantIds } from "@/lib/category-tree";
import { OrderStatus } from "@/enums/order";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import {
  layoutBricks,
  layoutBrickTabs,
  layoutBrickTabItems,
  adminReaders,
  products,
  productSkus,
  productSkuCosts,
  productCategories,
  orders,
  orderItems,
} from "@/lib/schema";
import { and, inArray, asc, count, desc, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import { notFound, redirect, forbidden } from "next/navigation";

export async function requireCatalogReader(callback = "/admin") {
  const id = await currentUserId();
  if (!id)
    redirect(
      "/auth/signin?callback=" + (callback.includes("?") ? encodeURIComponent(callback) : callback),
    );
  const db = getDatabase();
  const [reader] = await db
    .select({
      id: adminReaders.userId,
      ...permissionFields,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, id))
    .limit(1);
  if (!reader) forbidden();
  return reader;
}

export const catalogFilters = [
  "all",
  "published",
  "unpublished",
  "missing",
  "out-of-stock",
  "available",
] as const;
export type CatalogFilter = (typeof catalogFilters)[number];
export type CatalogSort = "newest" | "price" | "sales" | "stock";
export type CatalogDirection = "asc" | "desc";
export type CatalogSearch = {
  filter?: CatalogFilter;
  query?: string;
  category?: number;
  sort?: CatalogSort;
  direction?: CatalogDirection;
};
export async function readCatalog(
  page: number,
  missingOnly = false,
  callback = "/admin",
  search: CatalogSearch = {},
) {
  const reader = await requireCatalogReader(callback);
  if (!reader.canReadCatalog) forbidden();
  const db = getDatabase();
  const size = 20;
  // 先按商品分页，再汇总该页规格。一个商品的多条 SKU 不占用额外分页名额。
  const filter = missingOnly ? "missing" : (search.filter ?? "all");
  const q = search.query?.trim().slice(0, 100);
  const inventory = db
    .select({
      productId: productSkus.productId,
      variants: sql<number>`count(*)`.as("sku_count"),
      stock: sql<string>`sum(${productSkus.stocks})`.as("stock_total"),
      minPrice: sql<string>`min(${productSkus.price})`.as("min_price"),
      costPrice: sql<
        string | null
      >`nullif(substring_index(group_concat(coalesce(cast(${productSkuCosts.costPrice} as char),'_') order by ${productSkus.price},${productSkus.id}),',',1),'_')`.as(
        "min_cost_price",
      ),
      originalPrice: sql<
        string | null
      >`nullif(substring_index(group_concat(coalesce(cast(${productSkus.originalPrice} as char),'_') order by ${productSkus.price},${productSkus.id}),',',1),'_')`.as(
        "min_original_price",
      ),
    })
    .from(productSkus)
    .leftJoin(productSkuCosts, eq(productSkuCosts.skuId, productSkus.id))
    .groupBy(productSkus.productId)
    .as("inventory");
  const paid = db
    .select({
      productId: orderItems.productId,
      units: sql<number>`sum(${orderItems.quantity})`.as("paid_units"),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        isNotNull(orders.paymentTime),
        ne(orders.status, OrderStatus.CANCELED),
        ne(orders.status, OrderStatus.REFUNDED),
      ),
    )
    .groupBy(orderItems.productId)
    .as("paid_sales");
  const statusPredicate =
    filter === "published"
      ? eq(products.enabled, true)
      : filter === "unpublished"
        ? eq(products.enabled, false)
        : filter === "missing"
          ? and(eq(products.enabled, true), sql`${inventory.productId} is null`)
          : filter === "out-of-stock"
            ? and(
                eq(products.enabled, true),
                sql`${inventory.productId} is not null and ${inventory.stock} <= 0`,
              )
            : filter === "available"
              ? and(eq(products.enabled, true), sql`${inventory.stock} > 0`)
              : undefined;
  const categories = await db
    .select({
      id: productCategories.id,
      name: productCategories.name,
      parentId: productCategories.parentId,
    })
    .from(productCategories)
    .orderBy(productCategories.parentId, productCategories.sortNo, productCategories.id);
  // A parent filter includes all its descendants, not only one direct
  // child level. The same category snapshot drives the selector and query.
  // Current taxonomy writes still enforce two levels; historical/imported
  // deeper data is handled without changing storefront or schema semantics.
  const categoryPredicate = search.category
    ? inArray(products.categoryId, categoryDescendantIds(categories, search.category))
    : undefined;
  const keywordPredicate = q
    ? or(
        sql`locate(${q}, ${products.name}) > 0`,
        sql`locate(${q}, ${products.slug}) > 0`,
        /^[1-9]\d*$/.test(q) && Number.isSafeInteger(Number(q))
          ? eq(products.id, Number(q))
          : undefined,
      )
    : undefined;
  const price = sql<string>`coalesce(${inventory.minPrice},${products.price})`;
  const sales = sql<number>`coalesce(${paid.units},0)`;
  const filterPredicate = and(statusPredicate, keywordPredicate, categoryPredicate);
  const orderBy = search.direction === "asc" ? asc : desc;
  const orderField =
    search.sort === "price"
      ? price
      : search.sort === "sales"
        ? sales
        : search.sort === "stock"
          ? sql`coalesce(${inventory.stock},0)`
          : products.id;
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      enabled: products.enabled,
      pictureUrl: products.pictureUrl,
      categoryName: productCategories.name,
      slug: products.slug,
      variants: sql<number>`coalesce(${inventory.variants},0)`,
      stock: inventory.stock,
      minPrice: price,
      costPrice: inventory.costPrice,
      originalPrice: sql<
        string | null
      >`case when ${inventory.productId} is null then ${products.originalPrice} else ${inventory.originalPrice} end`,
      sales,
    })
    .from(products)
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .leftJoin(inventory, eq(products.id, inventory.productId))
    .leftJoin(paid, eq(products.id, paid.productId))
    .where(filterPredicate)
    .orderBy(orderBy(orderField), desc(products.id))
    .limit(size + 1)
    .offset((page - 1) * size);
  if (page > 1 && !rows.length) notFound();
  const current = rows.slice(0, size);
  const placements = current.length
    ? await db
        .select({
          productId: layoutBrickTabItems.productId,
          floor: layoutBricks.name,
          tab: layoutBrickTabs.name,
        })
        .from(layoutBrickTabItems)
        .innerJoin(layoutBrickTabs, eq(layoutBrickTabs.id, layoutBrickTabItems.parentId))
        .innerJoin(layoutBricks, eq(layoutBricks.id, layoutBrickTabs.parentId))
        .where(
          inArray(
            layoutBrickTabItems.productId,
            current.map((item) => item.id),
          ),
        )
        .orderBy(layoutBricks.id, layoutBrickTabs.id)
    : [];
  const [totalRow] = await db
    .select({ total: count(products.id) })
    .from(products)
    .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
    .leftJoin(inventory, eq(products.id, inventory.productId))
    .where(filterPredicate);
  const groups = Map.groupBy(placements, (row) => row.productId);
  return {
    total: Number(totalRow.total),
    categories,
    pageSize: size,
    canPublish: reader.canPublish === true,
    canImport: Boolean(reader.canCreateProduct && reader.canEditCatalog),
    canCreate: reader.canCreateProduct === true,
    items: current.map((item) => ({
      ...item,
      variants: Number(item.variants),
      sales: Number(item.sales),
      placements: [...new Set(groups.get(item.id)?.map((row) => row.floor + " · " + row.tab))],
    })),
    hasNext: rows.length > size,
  };
}
