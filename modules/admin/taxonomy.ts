import { invalidateCatalogSearch } from "@/modules/products/search-revision";
import { z } from "zod";
import { getDatabase } from "@/infrastructure/database";
import {
  adminReaders,
  contentEditEvents,
  productCategories,
  productLabels,
  products,
  productLabelRelations,
} from "@/lib/schema";
import { eq, asc, count, inArray } from "drizzle-orm";
import { currentUserId } from "@/modules/auth/session";
import { requireCatalogReader } from "./catalog";
import { forbidden } from "next/navigation";
import { Result } from "@/lib/result";

export async function readTaxonomy() {
  const reader = await requireCatalogReader("/admin/categories");
  if (!reader.canReadCatalog) forbidden();
  const db = getDatabase();
  const [grant] = await db
    .select({ edit: adminReaders.canManageTaxonomy })
    .from(adminReaders)
    .where(eq(adminReaders.userId, reader.id))
    .limit(1);
  const [categories, labels, productCounts, labelCounts] = await Promise.all([
    db
      .select()
      .from(productCategories)
      .orderBy(asc(productCategories.sortNo), asc(productCategories.id)),
    db.select().from(productLabels).orderBy(productLabels.categoryId, productLabels.id),
    db
      .select({ id: products.categoryId, total: count() })
      .from(products)
      .groupBy(products.categoryId),
    db
      .select({ id: productLabelRelations.labelId, total: count() })
      .from(productLabelRelations)
      .groupBy(productLabelRelations.labelId),
  ]);
  return {
    categories: categories.map((row) => ({
      ...row,
      products: productCounts.find((c) => c.id === row.id)?.total ?? 0,
    })),
    labels: labels.map((row) => ({
      ...row,
      products: labelCounts.find((c) => c.id === row.id)?.total ?? 0,
    })),
    canImport: Boolean(reader.canCreateProduct && reader.canEditCatalog),
    canCreate: reader.canCreateProduct,
    canEdit: grant?.edit === true,
  };
}
const id = z.number().int().positive().safe();
const path = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (s) =>
        !s ||
        (s.startsWith("/") && !s.startsWith("//") && !s.includes(String.fromCharCode(92))) ||
        (URL.canParse(s) && new URL(s).protocol === "https:"),
      "图片地址必须为站内或 HTTPS 链接",
    );
const input = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("category"),
    id: id.optional(),
    name: z.string().trim().min(1).max(32),
    parentId: z.number().int().nonnegative().safe(),
    sortNo: z.number().int().nonnegative().max(99999),
    pictureUrl: path(200),
  }),
  z.object({
    kind: z.literal("label"),
    id: id.optional(),
    name: z.string().trim().min(1).max(100),
    categoryId: id,
    pictureUrl: path(255),
  }),
]);
export async function saveTaxonomy(raw: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请先登录");
  const result = input.safeParse(raw);
  if (!result.success) return Result.fail("请核对名称、分类及图片地址");
  const data = result.data;
  try {
    const committed = await getDatabase().transaction(async (tx) => {
      const [grant] = await tx
        .select({ allowed: adminReaders.canManageTaxonomy })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有商品资料维护权限");
      // Lock taxonomy in deterministic order to enforce the two-level storefront model.
      const categories = await tx
        .select()
        .from(productCategories)
        .orderBy(productCategories.id)
        .for("update");
      let resourceId = data.id,
        before: unknown = null;
      if (data.kind === "category") {
        const existing = categories.find((row) => row.id === data.id);
        if (data.id && !existing) return Result.fail("分类不存在");
        if (data.parentId) {
          const parent = categories.find((row) => row.id === data.parentId);
          if (!parent || parent.parentId !== 0 || parent.id === data.id)
            return Result.fail("只能选择其他一级分类作为父级");
          if (existing && categories.some((row) => row.parentId === existing.id))
            return Result.fail("含子分类的一级类目不能直接移动");
        }
        const value = {
          name: data.name,
          parentId: data.parentId,
          sortNo: data.sortNo,
          pictureUrl: data.pictureUrl || null,
        };
        before = existing ?? null;
        if (resourceId)
          await tx.update(productCategories).set(value).where(eq(productCategories.id, resourceId));
        else
          [resourceId] = (await tx.insert(productCategories).values(value).$returningId()).map(
            (row) => row.id,
          );
      } else {
        if (!categories.some((row) => row.id === data.categoryId))
          return Result.fail("所属分类不存在");
        const [existing] = data.id
          ? await tx.select().from(productLabels).where(eq(productLabels.id, data.id)).for("update")
          : [undefined];
        if (data.id && !existing) return Result.fail("标签不存在");
        if (existing && existing.categoryId !== data.categoryId) {
          const references = await tx
            .select({ id: productLabelRelations.productId })
            .from(productLabelRelations)
            .where(eq(productLabelRelations.labelId, existing.id));
          if (references.length) {
            const owners = await tx
              .select({ categoryId: products.categoryId })
              .from(products)
              .where(
                inArray(
                  products.id,
                  references.map((r) => r.id),
                ),
              );
            if (
              owners.length !== references.length ||
              owners.some((r) => r.categoryId !== data.categoryId)
            )
              return Result.fail("标签已关联其他分类的商品，请先调整商品标签");
          }
        }
        const value = {
          name: data.name,
          categoryId: data.categoryId,
          pictureUrl: data.pictureUrl || null,
        };
        before = existing ?? null;
        if (resourceId)
          await tx.update(productLabels).set(value).where(eq(productLabels.id, resourceId));
        else
          [resourceId] = (await tx.insert(productLabels).values(value).$returningId()).map(
            (row) => row.id,
          );
      }
      if (!resourceId) throw Error("未生成分类编号");
      await tx
        .insert(contentEditEvents)
        .values({ actorId, resource: data.kind, resourceId, beforeData: before, afterData: data });
      return Result.ok<void>();
    });
    if (committed.ok) await invalidateCatalogSearch();
    return committed;
  } catch {
    return Result.fail("保存失败，请核对分类或标签名称是否重复");
  }
}
