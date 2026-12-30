import { createHash } from "node:crypto";
import { eq, inArray, and, sql, isNull } from "drizzle-orm";
import { retryDeadlock } from "@/modules/product-launch/transaction";
import {
  changedLivePrices,
  liveCatalogError,
  liveFlashPriceError,
} from "@/modules/products/live-maintenance";
import { notFound, redirect, forbidden } from "next/navigation";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import {
  products,
  productSkus,
  productSkuCosts,
  productCategories,
  productLabels,
  productLabelRelations,
  adminReaders,
  catalogEditEvents,
  cartItems,
} from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import { dynamicTemplateId } from "@/modules/products/presentation";
import { readProductDynamicTabs } from "@/modules/products/dynamic-tabs-read";
import { replaceProductDynamicTabs } from "@/modules/products/dynamic-tab-bindings";
import { configuredDynamicTabs } from "@/modules/products/dynamic-tabs";
import { Result } from "@/lib/result";
import { resolveVariantMedia } from "@/modules/products/variant-media";
import { pruneAttributeTranslations } from "@/modules/products/localization";
import {
  cardPrices,
  validateCatalog,
  validVariantMediaConfig,
  type CatalogInput,
} from "@/modules/products/maintenance";

const fields = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  categoryId: products.categoryId,
  description: products.description,
  translations: products.translations,
  attributeTranslations: products.attributeTranslations,
  variantMedia: products.variantMedia,
  enabled: products.enabled,
  pictureUrl: products.pictureUrl,
  staticDetails: products.staticDetails,
  detailMode: products.detailMode,
  detailTemplate: products.detailTemplate,
};
const skuFields = {
  id: productSkus.id,
  name: productSkus.name,
  attributes: productSkus.attributes,
  translations: productSkus.translations,
  attributeRevision: productSkus.attributeRevision,
  price: productSkus.price,
  originalPrice: productSkus.originalPrice,
  stocks: productSkus.stocks,
  limits: productSkus.limits,
  pictureUrl: productSkus.pictureUrl,
  gallery: productSkus.gallery,
  mediaOverride: productSkus.mediaOverride,
};
export async function lockedCatalog(tx: Transaction, id: number) {
  const [product] = await tx.select(fields).from(products).where(eq(products.id, id)).for("update");
  if (!product) return null;
  const variants = await tx
    .select(skuFields)
    .from(productSkus)
    .where(and(eq(productSkus.productId, id), isNull(productSkus.deletedAt)))
    .orderBy(productSkus.id)
    .for("update");
  const labels = await tx
    .select({ id: productLabelRelations.labelId })
    .from(productLabelRelations)
    .where(eq(productLabelRelations.productId, id))
    .orderBy(productLabelRelations.labelId)
    .for("update");
  const costs = variants.length
    ? await tx
        .select({ skuId: productSkuCosts.skuId, costPrice: productSkuCosts.costPrice })
        .from(productSkuCosts)
        .where(
          inArray(
            productSkuCosts.skuId,
            variants.map((row) => row.id),
          ),
        )
        .for("update")
    : [];
  return {
    ...product,
    dynamicTabs: await readProductDynamicTabs(tx, id, product.detailTemplate, true),
    variants: variants.map((row) => ({
      ...row,
      costPrice: costs.find((cost) => cost.skuId === row.id)?.costPrice ?? null,
    })),
    labelIds: labels.map((row) => row.id),
  };
}
type Snapshot = NonNullable<Awaited<ReturnType<typeof lockedCatalog>>>;
export function version(snapshot: Snapshot) {
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
}
export async function getEditor(id: number) {
  const actor = await currentUserId();
  if (!actor) redirect("/auth/signin?callback=" + encodeURIComponent("/admin/products/" + id));
  const db = getDatabase();
  const [grant] = await db
    .select({
      edit: adminReaders.canEditCatalog,
      publish: adminReaders.canPublish,
      read: adminReaders.canReadCatalog,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, actor));
  if (!grant?.read) forbidden();
  const snapshot = await db.transaction((tx) => lockedCatalog(tx, id));
  if (!snapshot) notFound();
  const [categories, labels] = await Promise.all([
    db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        parentId: productCategories.parentId,
      })
      .from(productCategories)
      .orderBy(productCategories.parentId, productCategories.id),
    db
      .select({
        id: productLabels.id,
        name: productLabels.name,
        categoryId: productLabels.categoryId,
      })
      .from(productLabels)
      .orderBy(productLabels.id),
  ]);
  return {
    snapshot,
    adminUserId: actor,
    version: version(snapshot),
    categories,
    labels,
    canEdit: grant.edit === true,
    canPublish: grant.publish === true,
  };
}

export async function referenceError(tx: Transaction, categoryId: number, labelIds: number[]) {
  const [category] = await tx
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(eq(productCategories.id, categoryId))
    .for("share");
  if (!category) return "商品分类不存在";
  if (labelIds.length) {
    const labels = await tx
      .select({ id: productLabels.id })
      .from(productLabels)
      .where(and(eq(productLabels.categoryId, categoryId), inArray(productLabels.id, labelIds)))
      .for("share");
    if (labels.length !== labelIds.length) return "标签重复或不属于所选分类";
  }
}

export async function publicationCheck(tx: Transaction, item: Snapshot) {
  if (!item.pictureUrl?.trim()) return Result.fail("请先补齐商品主图");
  const parsed = validateCatalog(item);
  if (!parsed.ok) return parsed;
  if (!item.variants.length) return Result.fail("请先添加可购买的规格");
  if (item.variants.some((v) => !v.pictureUrl?.trim())) return Result.fail("请先补齐规格图片");
  if (!item.variants.some((v) => v.stocks > 0)) return Result.fail("至少一个规格有库存才能上架");
  const error = await referenceError(tx, item.categoryId, item.labelIds);
  return error ? Result.fail(error) : Result.ok(cardPrices(parsed.data.variants));
}

function identity(row: Pick<CatalogInput["variants"][number], "attributes">) {
  return JSON.stringify(row.attributes.map((a) => [a.name, a.value]));
}
export async function saveCatalog(
  id: number,
  expected: string,
  input: unknown,
  labelIds: number[],
) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !Array.isArray(labelIds) ||
    !labelIds.every((n) => Number.isSafeInteger(n) && n > 0)
  )
    return Result.fail("商品或标签无效");
  const parsed = validateCatalog(input);
  if (!parsed.ok) return parsed;
  const {
    name,
    categoryId,
    description,
    variants,
    pictureUrl,
    slug,
    staticDetails,
    translations,
    attributeTranslations,
    variantMedia,
    detailMode,
    detailTemplate,
    dynamicTabs,
  } = parsed.data;
  try {
    const committed = await retryDeadlock(() =>
      getDatabase().transaction(async (tx) => {
        const [grant] = await tx
          .select({ allowed: adminReaders.canEditCatalog })
          .from(adminReaders)
          .where(eq(adminReaders.userId, actorId))
          .for("share");
        if (!grant?.allowed) return Result.fail("没有商品资料维护权限");
        const before = await lockedCatalog(tx, id);
        if (!before || version(before) !== expected)
          return Result.fail("商品资料或库存已变化，请刷新后重新核对");
        if (before.enabled) {
          const issue = liveCatalogError(before, parsed.data);
          if (issue) return Result.fail(issue);
          const changedPrices = changedLivePrices(before, parsed.data);
          if (changedPrices.length) {
            // The catalog snapshot already holds every SKU row lock. Flash
            // configuration and order reservation use those same SKU locks, so
            // an enabled offer cannot be changed concurrently behind this check.
            const [conflicts] = await tx.execute(sql`
            SELECT i.id FROM flash_sale_items i
            JOIN flash_sale_sessions s ON s.id=i.session_id
            WHERE s.enabled=1 AND s.ends_at>UTC_TIMESTAMP(3) AND (${sql.join(
              changedPrices.map(({ id, price }) => sql`(i.sku_id=${id} AND i.price>=${price})`),
              sql` OR `,
            )}) LIMIT 1 FOR SHARE`);
            if ((conflicts as unknown as unknown[]).length) return Result.fail(liveFlashPriceError);
          }
        }
        // When saves omit media config/overrides, preserve them unless the
        // edited canonical axes would orphan a configured group (reject safely).
        if (variantMedia === undefined && !validVariantMediaConfig(before.variantMedia, variants))
          return Result.fail("请选择有效且不重复的共享图库属性值");
        const mainPicture = pictureUrl ?? before.pictureUrl;
        const existingIds = variants.flatMap((row) => (row.id === undefined ? [] : [row.id]));
        const validIds = new Set(before.variants.map((row) => row.id));
        if (
          new Set(existingIds).size !== existingIds.length ||
          existingIds.some((id) => !validIds.has(id))
        )
          return Result.fail("规格编号无效或已移除，请刷新后重新核对");
        const retained = new Set(existingIds);
        const removedSkuIds = before.variants
          .filter((row) => !retained.has(row.id))
          .map((row) => row.id);
        const error = await referenceError(tx, categoryId, labelIds);
        if (error) return Result.fail(error);
        const selectedPage =
          detailMode === "dynamic" ? dynamicTemplateId(detailTemplate) : undefined;
        if (selectedPage) {
          const tabs =
            dynamicTabs ??
            (before.detailTemplate === detailTemplate
              ? before.dynamicTabs
              : configuredDynamicTabs(detailTemplate));
          if (!tabs.length || !(await replaceProductDynamicTabs(tx, id, tabs, actorId)))
            return Result.fail("请先保存有效的动态商品详情");
        } else if (detailMode !== undefined && dynamicTemplateId(before.detailTemplate)) {
          await replaceProductDynamicTabs(tx, id, [], actorId);
        }
        await tx
          .update(products)
          .set({
            name,
            categoryId,
            description,
            ...(translations !== undefined ? { translations } : {}),
            ...(variantMedia !== undefined ? { variantMedia } : {}),
            ...(attributeTranslations !== undefined
              ? { attributeTranslations }
              : before.attributeTranslations
                ? {
                    attributeTranslations: pruneAttributeTranslations(
                      before.attributeTranslations,
                      variants.flatMap((v) => v.attributes),
                    ),
                  }
                : {}),
            pictureUrl: mainPicture,
            ...(slug !== undefined ? { slug } : {}),
            ...(staticDetails !== undefined
              ? {
                  staticDetails:
                    staticDetails?.map((group) => ({
                      ...group,
                      translations:
                        group.translations ??
                        before.staticDetails?.find((old) => old.name === group.name)
                          ?.translations ??
                        undefined,
                    })) ?? null,
                }
              : {}),
            ...(detailMode !== undefined
              ? { detailMode, detailTemplate: detailMode === "dynamic" ? detailTemplate : null }
              : {}),
            ...cardPrices(variants),
          })
          .where(eq(products.id, id));
        // Retain the original row for order cancellation/refund stock returns,
        // flash-sale allocation history and existing cart/favorite references.
        // Current catalog readers and purchase admission exclude tombstones.
        for (const removedId of removedSkuIds) {
          const historical = before.variants.find((row) => row.id === removedId)!;
          const pictureUrl = resolveVariantMedia(
            before.variantMedia,
            historical,
            before.pictureUrl,
          ).pictureUrl;
          await tx
            .update(productSkus)
            .set({ deletedAt: sql`UTC_TIMESTAMP(3)`, pictureUrl })
            .where(
              and(
                eq(productSkus.productId, id),
                eq(productSkus.id, removedId),
                isNull(productSkus.deletedAt),
              ),
            );
        }
        // Keep the cart row visible and removable, but deselect retired SKU
        // lines atomically so unrelated valid checked items can still settle.
        if (removedSkuIds.length)
          await tx
            .update(cartItems)
            .set({ checked: false })
            .where(and(inArray(cartItems.skuId, removedSkuIds), eq(cartItems.checked, true)));
        for (const row of variants) {
          const { id: skuId, costPrice, ...values } = row;
          let targetSkuId = skuId;
          if (skuId) {
            const original = before.variants.find((v) => v.id === skuId)!;
            const changedIdentity = identity(original) !== identity(row);
            await tx
              .update(productSkus)
              .set({
                name: values.name,
                ...(values.translations !== undefined ? { translations: values.translations } : {}),
                ...(values.mediaOverride !== undefined
                  ? { mediaOverride: values.mediaOverride }
                  : {}),
                ...(changedIdentity
                  ? {
                      attributes: values.attributes,
                      attributeRevision: (original.attributeRevision ?? 1) + 1,
                    }
                  : {}),
                price: values.price,
                originalPrice: values.originalPrice,
                limits: values.limits,
                stocks: values.stocks,
                ...(values.pictureUrl !== undefined
                  ? { pictureUrl: values.pictureUrl || mainPicture }
                  : {}),
                ...(values.gallery !== undefined ? { gallery: values.gallery } : {}),
              })
              .where(
                and(
                  eq(productSkus.id, skuId),
                  eq(productSkus.productId, id),
                  isNull(productSkus.deletedAt),
                ),
              );
          } else {
            const [created] = await tx
              .insert(productSkus)
              .values({
                ...values,
                productId: id,
                pictureUrl: values.pictureUrl || mainPicture,
                gallery: values.gallery ?? [],
              })
              .$returningId();
            targetSkuId = created.id;
          }
          if (targetSkuId && costPrice !== undefined) {
            if (costPrice === null)
              await tx.delete(productSkuCosts).where(eq(productSkuCosts.skuId, targetSkuId));
            else
              await tx
                .insert(productSkuCosts)
                .values({ skuId: targetSkuId, costPrice })
                .onDuplicateKeyUpdate({ set: { costPrice } });
          }
        }
        const removed = before.labelIds.filter((label) => !labelIds.includes(label));
        if (removed.length)
          await tx
            .delete(productLabelRelations)
            .where(
              and(
                eq(productLabelRelations.productId, id),
                inArray(productLabelRelations.labelId, removed),
              ),
            );
        const added = labelIds.filter((label) => !before.labelIds.includes(label));
        if (added.length)
          await tx
            .insert(productLabelRelations)
            .values(added.map((labelId) => ({ productId: id, labelId })));
        const after = await lockedCatalog(tx, id);
        if (!after) throw new Error("商品读取失败");
        await tx
          .insert(catalogEditEvents)
          .values({ productId: id, actorId, beforeData: before, afterData: after });
        return Result.ok(version(after));
      }),
    );
    return committed;
  } catch (e) {
    if (
      e instanceof Error &&
      e.cause instanceof Error &&
      "code" in e.cause &&
      e.cause.code === "ER_DUP_ENTRY"
    )
      return Result.fail("商品名或关联记录重复，请核对");
    throw e;
  }
}
