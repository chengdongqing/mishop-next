import { hasLabelOrder, labelOrder } from "@/modules/products/label-order";
import { z } from "zod";
import { getDatabase } from "@/infrastructure/database";
import {
  adminReaders,
  contentEditEvents,
  productCategories,
  productLabels,
  products,
  productLabelRelations,
  layoutHeroCategoryItems,
} from "@/lib/schema";
import { eq, asc, count, inArray, and, sql } from "drizzle-orm";
import { currentUserId } from "@/modules/auth/session";
import { requireCatalogReader } from "./catalog";
import { forbidden } from "next/navigation";
import { Result } from "@/lib/result";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { translationSchema, equalTranslations } from "./content-translations";

const taxonomyAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("delete"),
    kind: z.enum(["category", "label"]),
    id: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("reorder"),
    kind: z.enum(["category", "label"]),
    parentId: z.number().int().nonnegative(),
    before: z.array(z.number().int().positive()),
    after: z.array(z.number().int().positive()),
  }),
]);
async function changeTaxonomy(raw: unknown, actorId: number): Promise<Result<void>> {
  const parsed = taxonomyAction.safeParse(raw);
  if (!parsed.success) return Result.fail("请求无效");
  const command = parsed.data;
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canManageTaxonomy })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return Result.fail("没有商品资料维护权限");
    const categories = await tx
      .select()
      .from(productCategories)
      .orderBy(productCategories.id)
      .for("update");
    if (command.action === "reorder") {
      if (command.kind === "label") {
        if (!(await hasLabelOrder())) return Result.fail("标签排序需要先更新数据库结构");
        const order = labelOrder(true);
        const siblings = await tx
          .select({ id: productLabels.id, sortNo: order })
          .from(productLabels)
          .where(eq(productLabels.categoryId, command.parentId))
          .orderBy(order, productLabels.id)
          .for("update");
        const positions = new Map(command.after.map((id, i) => [id, i]));
        if (
          command.before.length !== siblings.length ||
          positions.size !== siblings.length ||
          command.after.length !== siblings.length ||
          siblings.some((row, i) => command.before[i] !== row.id || !positions.has(row.id))
        )
          return Result.fail("标签已变更，请刷新");
        for (const row of siblings) {
          const sortNo = positions.get(row.id)!;
          if (sortNo === row.sortNo) continue;
          await tx.execute(
            sql`update ${productLabels} set sort_no = ${sortNo} where ${productLabels.id} = ${row.id}`,
          );
          await tx.insert(contentEditEvents).values({
            actorId,
            resource: "label",
            resourceId: row.id,
            beforeData: { sortNo: row.sortNo },
            afterData: { action: "reorder", sortNo },
          });
        }
        return Result.ok<void>();
      }
      const siblings = categories
        .filter((c) => c.parentId === command.parentId)
        .sort((a, b) => a.sortNo - b.sortNo || a.id - b.id);
      const positions = new Map(command.after.map((id, i) => [id, i]));
      if (
        command.before.length !== siblings.length ||
        positions.size !== siblings.length ||
        command.after.length !== siblings.length ||
        siblings.some((c, i) => command.before[i] !== c.id || !positions.has(c.id))
      )
        return Result.fail("分类已变更，请刷新");
      for (const row of siblings) {
        const sortNo = positions.get(row.id)!;
        if (sortNo === row.sortNo) continue;
        await tx.update(productCategories).set({ sortNo }).where(eq(productCategories.id, row.id));
        await tx.insert(contentEditEvents).values({
          actorId,
          resource: "category",
          resourceId: row.id,
          beforeData: { sortNo: row.sortNo },
          afterData: { action: "reorder", sortNo },
        });
      }
    } else {
      const category = categories.find((c) => c.id === command.id);
      const [label] =
        command.kind === "label"
          ? await tx
              .select()
              .from(productLabels)
              .where(eq(productLabels.id, command.id))
              .for("update")
          : [undefined];
      const row = command.kind === "category" ? category : label;
      if (!row) return Result.fail("记录不存在");
      const [hero] = await tx
        .select({ id: layoutHeroCategoryItems.id })
        .from(layoutHeroCategoryItems)
        .where(
          and(
            eq(layoutHeroCategoryItems.associatedId, command.id),
            eq(
              layoutHeroCategoryItems.type,
              command.kind === "category"
                ? LayoutHeroCategoryItemType.CATEGORY
                : LayoutHeroCategoryItemType.LABEL,
            ),
          ),
        )
        .limit(1);
      if (hero) return Result.fail("记录正在首页使用");
      if (command.kind === "category") {
        const [product] = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.categoryId, command.id))
          .limit(1);
        const [related] = await tx
          .select({ id: productLabels.id })
          .from(productLabels)
          .where(eq(productLabels.categoryId, command.id))
          .limit(1);
        if (product || related || categories.some((c) => c.parentId === command.id))
          return Result.fail("分类仍有子分类、商品或标签");
        await tx.delete(productCategories).where(eq(productCategories.id, command.id));
      } else {
        const [reference] = await tx
          .select({ id: productLabelRelations.productId })
          .from(productLabelRelations)
          .where(eq(productLabelRelations.labelId, command.id))
          .limit(1);
        if (reference) return Result.fail("标签仍有关联商品");
        await tx.delete(productLabels).where(eq(productLabels.id, command.id));
      }
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: command.kind,
        resourceId: command.id,
        beforeData: row,
        afterData: { action: "delete" },
      });
    }
    return Result.ok<void>();
  });
}

export async function readTaxonomy() {
  const reader = await requireCatalogReader("/admin/categories");
  if (!reader.canReadCatalog) forbidden();
  const db = getDatabase();
  const [grant] = await db
    .select({ edit: adminReaders.canManageTaxonomy })
    .from(adminReaders)
    .where(eq(adminReaders.userId, reader.id))
    .limit(1);
  const labelOrderReady = await hasLabelOrder();
  const [categories, labels, productCounts, labelCounts] = await Promise.all([
    db
      .select()
      .from(productCategories)
      .orderBy(asc(productCategories.sortNo), asc(productCategories.id)),
    db
      .select()
      .from(productLabels)
      .orderBy(productLabels.categoryId, labelOrder(labelOrderReady), productLabels.id),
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
    labelOrderReady,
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
    translations: translationSchema(["name"] as const, { name: 32 }),
    expectedTranslations: translationSchema(["name"] as const, { name: 32 }),
    expectedLocalizedBase: z.object({ name: z.string().optional() }).optional(),
    parentId: z.number().int().nonnegative().safe(),
    sortNo: z.number().int().nonnegative().max(99999),
    pictureUrl: path(200),
  }),
  z.object({
    kind: z.literal("label"),
    id: id.optional(),
    name: z.string().trim().min(1).max(100),
    translations: translationSchema(["name"] as const, { name: 100 }),
    expectedTranslations: translationSchema(["name"] as const, { name: 100 }),
    expectedLocalizedBase: z.object({ name: z.string().optional() }).optional(),
    categoryId: id,
    pictureUrl: path(255),
  }),
]);
export async function saveTaxonomy(raw: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请先登录");
  if (raw && typeof raw === "object" && "action" in raw) {
    try {
      const result = await changeTaxonomy(raw, actorId);
      return result;
    } catch {
      return Result.fail("操作失败，请刷新后重试");
    }
  }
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
      let persistedTranslations = data.translations;
      if (data.kind === "category") {
        const existing = categories.find((row) => row.id === data.id);
        if (data.id && !existing) return Result.fail("分类不存在");
        if (
          existing &&
          data.expectedLocalizedBase?.name !== undefined &&
          existing.name !== data.expectedLocalizedBase.name
        )
          return Result.fail("内容已变更，请刷新");
        if (
          existing &&
          data.expectedTranslations !== undefined &&
          !equalTranslations(existing.translations, data.expectedTranslations)
        )
          return Result.fail("内容已变更，请刷新");
        persistedTranslations = data.translations ?? existing?.translations ?? undefined;
        if (data.parentId) {
          const parent = categories.find((row) => row.id === data.parentId);
          if (!parent || parent.parentId !== 0 || parent.id === data.id)
            return Result.fail("只能选择其他一级分类作为父级");
          if (existing && categories.some((row) => row.parentId === existing.id))
            return Result.fail("含子分类的一级类目不能直接移动");
        }
        const value = {
          name: data.name,
          ...(data.translations !== undefined ? { translations: data.translations } : {}),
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
        if (
          existing &&
          data.expectedLocalizedBase?.name !== undefined &&
          existing.name !== data.expectedLocalizedBase.name
        )
          return Result.fail("内容已变更，请刷新");
        if (
          existing &&
          data.expectedTranslations !== undefined &&
          !equalTranslations(existing.translations, data.expectedTranslations)
        )
          return Result.fail("内容已变更，请刷新");
        persistedTranslations = data.translations ?? existing?.translations ?? undefined;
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
          ...(data.translations !== undefined ? { translations: data.translations } : {}),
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
        if (
          resourceId &&
          (!existing || existing.categoryId !== data.categoryId) &&
          (await hasLabelOrder())
        ) {
          const [last] = await tx
            .select({ sortNo: labelOrder(true) })
            .from(productLabels)
            .where(eq(productLabels.categoryId, data.categoryId))
            .orderBy(sql`${labelOrder(true)} desc`)
            .limit(1);
          await tx.execute(
            sql`update ${productLabels} set sort_no = ${(last?.sortNo ?? 0) + 1} where ${productLabels.id} = ${resourceId}`,
          );
        }
      }
      if (!resourceId) throw Error("未生成分类编号");
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: data.kind,
        resourceId,
        beforeData: before,
        afterData: { ...data, translations: persistedTranslations ?? null },
      });
      return Result.ok<void>();
    });
    return committed;
  } catch {
    return Result.fail("保存失败，请核对分类或标签名称是否重复");
  }
}
