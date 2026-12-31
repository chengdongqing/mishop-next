import { z } from "zod";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { referenceError } from "./editor";
import { parseStaticImport } from "@/modules/products/static-import";
import { cardPrices } from "@/modules/products/maintenance";
import {
  productSkus,
  products,
  productLabelRelations,
  adminReaders,
  catalogEditEvents,
} from "@/lib/schema";
import { eq } from "drizzle-orm";
import { Result } from "@/lib/result";
import { catalogImage, catalogSlug } from "@/modules/products/maintenance";
import { productTranslationsSchema } from "@/modules/products/localization-schema";

const draft = z.object({
  name: z.string().trim().min(1).max(100),
  categoryId: z.number().int().positive().safe(),
  pictureUrl: catalogImage,
  slug: catalogSlug,
  description: z.string().trim().max(4000).nullable(),
  translations: productTranslationsSchema,
});
export async function createProductDraft(raw: unknown): Promise<Result<number>> {
  const parsed = draft.safeParse(raw);
  if (!parsed.success) return Result.fail("请核对商品名称、分类、图片和访问标识");
  return saveDraft(parsed.data);
}
export async function importProductDraft(raw: unknown): Promise<Result<number>> {
  const parsed = parseStaticImport(raw);
  if (!parsed.ok) return parsed;
  if (!parsed.data.variants.length) return Result.fail("原始商品数据没有完整的可导入销售规格");
  return saveDraft(parsed.data);
}
type Imported = Extract<ReturnType<typeof parseStaticImport>, { ok: true }>["data"];
async function saveDraft(data: z.infer<typeof draft> | Imported): Promise<Result<number>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const imported = "importSource" in data ? data : null;
  const variants = imported?.variants ?? [];
  try {
    const committed = await getDatabase().transaction(async (tx) => {
      const [grant] = await tx
        .select({
          read: adminReaders.canReadCatalog,
          edit: adminReaders.canEditCatalog,
          allowed: adminReaders.canCreateProduct,
        })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有新建商品权限");
      if (imported && (!grant.read || !grant.edit)) return Result.fail("导入须拥有编辑商品权限");
      if (imported) {
        const [duplicate] = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.importSource, imported.importSource))
          .limit(1);
        if (duplicate)
          return Result.fail("该链接已导入商品 #" + duplicate.id + "，请前往商品管理核对");
      }
      const labelIds = imported?.labelIds ?? [];
      const invalid = await referenceError(tx, data.categoryId, labelIds);
      if (invalid) return Result.fail(invalid);
      const value = {
        name: data.name,
        slug: data.slug,
        categoryId: data.categoryId,
        description: data.description,
        translations: data.translations,
        attributeTranslations: imported?.attributeTranslations,
        variantMedia: imported?.variantMedia,
        pictureUrl: data.pictureUrl,
        ...(imported
          ? {
              importSource: imported.importSource,
              staticDetails: imported.staticDetails,
              detailMode: "static" as const,
            }
          : {}),
        enabled: false,
        price: "0.00",
        ...cardPrices(variants),
        sales: 0,
      };
      const [row] = await tx.insert(products).values(value).$returningId();
      if (variants.length)
        await tx.insert(productSkus).values(
          variants.map((v) => ({
            productId: row.id,
            name: v.name,
            translations: v.translations,
            price: v.price,
            originalPrice: v.originalPrice,
            limits: v.limits,
            attributes: v.attributes,
            pictureUrl: v.pictureUrl || data.pictureUrl,
            gallery: v.gallery ?? [],
            mediaOverride: v.mediaOverride,
            stocks: v.stocks,
          })),
        );
      if (labelIds.length)
        await tx
          .insert(productLabelRelations)
          .values(labelIds.map((labelId) => ({ productId: row.id, labelId })));
      await tx.insert(catalogEditEvents).values({
        actorId,
        productId: row.id,
        beforeData: { created: false },
        afterData: { ...value, id: row.id, ...(imported ? { variants, labelIds } : {}) },
      });
      return Result.ok(row.id);
    });
    return committed;
  } catch {
    return Result.fail("创建失败，请核对商品名或访问标识是否重复");
  }
}
