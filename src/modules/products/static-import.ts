import { z } from "zod";
import { Result } from "@/lib/result";
import { validateCatalog, sharedVariantMediaSchema } from "./maintenance";
import {
  productTranslationsSchema,
  skuTranslationsSchema,
  groupTranslationsSchema,
} from "./localization-schema";
import type { ProductAttributeTranslations } from "@/types/product";

function allowedImage(s: string) {
  return (
    /^\/(?:uploads|files)\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/i.test(s) ||
    (/^https:\/\/(?:[a-z0-9-]+\.)*(?:mi\.com|mifile\.cn|mi-img\.com)\//i.test(s) &&
      !/[\\\s]/.test(s) &&
      URL.canParse(s))
  );
}
const photo = z
  .string()
  .trim()
  .max(200)
  .refine((s) => !s || allowedImage(s), "仅支持授权的官方图片地址或本站上传的文件");
// A provider-prefixed product ID is the import identity; never a URL.
const source = z.string().regex(/^mi:[1-9]\d{0,15}$/, "小米商品 ID 无效");
const record = z.object({
  source,
  name: z.string().trim().min(1).max(100),
  slug: z.string().nullable().default(null),
  categoryId: z.number().int().nonnegative().default(0),
  description: z.string().nullable().default(null),
  translations: productTranslationsSchema,
  attributeTranslations: z.custom<ProductAttributeTranslations | null>().optional(),
  variantMedia: sharedVariantMediaSchema(photo),
  pictureUrl: photo.default(""),
  staticDetails: z
    .array(
      z.object({
        name: z.string(),
        translations: groupTranslationsSchema,
        children: z.array(photo).max(100),
      }),
    )
    .max(20)
    .nullish(),
  variants: z
    .array(
      z.object({
        name: z.string(),
        translations: skuTranslationsSchema,
        attributes: z.array(z.object({ name: z.string(), value: z.string() })).max(12),
        initialStock: z.number().int().min(0).max(2147483647).optional(),
        price: z.string(),
        originalPrice: z.string().nullable().default(null),
        pictureUrl: photo.default(""),
        gallery: z.array(photo).max(30).default([]),
        mediaOverride: z.boolean().optional(),
        limits: z.number().nullable().default(null),
      }),
    )
    .max(500)
    .default([]),
  labelIds: z.array(z.number().int().positive()).max(100).default([]),
  detailMode: z.literal("static").optional(),
});
export function parseStaticImport(input: unknown, preview = false) {
  const parsed = record.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return Result.fail(
      "导入资料格式错误（" + issue.path.join(".") + "），请核对授权文件和图片地址",
    );
  }
  const { source: importSource, labelIds, categoryId, ...fields } = parsed.data;
  const variants = fields.variants.map((v) => ({
    ...v,
    stocks: preview ? 0 : (v.initialStock ?? 0),
    gallery: [...new Set(v.gallery)],
    pictureUrl: v.pictureUrl || v.gallery[0] || fields.pictureUrl,
  }));
  const staticDetails =
    fields.staticDetails?.map((t) => ({ ...t, children: [...new Set(t.children)] })) ?? null;
  // External catalogues may have no local category mapping. Require it at save time.
  const result = validateCatalog({
    ...fields,
    categoryId: preview && !categoryId ? 1 : categoryId,
    staticDetails,
    variants,
    detailMode: "static",
  });
  if (!result.ok) return Result.fail(result.error);
  return Result.ok({
    ...result.data,
    categoryId,
    pictureUrl: fields.pictureUrl,
    importSource,
    labelIds,
  });
}
export type ImportedProduct = Extract<ReturnType<typeof parseStaticImport>, { ok: true }>["data"];
