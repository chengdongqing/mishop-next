import Decimal from "decimal.js";
import { z } from "zod";
import { isRegisteredTemplate, dynamicTemplateId } from "./presentation";
import { dynamicTabsInput, primaryDynamicTab } from "./dynamic-tabs";
import {
  productTranslationsSchema,
  skuTranslationsSchema,
  groupTranslationsSchema,
} from "./localization-schema";
import { validateAttributeTranslations } from "./localization";
import type { ProductAttributeTranslations, VariantMedia, SkuAttribute } from "@/types/product";

const money = z
  .string()
  .trim()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, "金额最多八位整数、两位小数")
  .refine((v) => /^\d{1,8}(?:\.\d{1,2})?$/.test(v) && new Decimal(v).gt(0), "价格必须大于零")
  .transform((v) => new Decimal(v).toFixed(2));
const costMoney = z
  .string()
  .trim()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, "成本价最多八位整数、两位小数")
  .transform((v) => new Decimal(v).toFixed(2));
export const catalogImage = z
  .string()
  .trim()
  .max(200)
  .refine(
    (s) =>
      !s ||
      (s.startsWith("/") && !s.startsWith("//") && !s.includes(String.fromCharCode(92))) ||
      (URL.canParse(s) && new URL(s).protocol === "https:"),
    "图片必须为站内路径或 HTTPS 链接",
  );
export const catalogSlug = z
  .string()
  .trim()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "访问标识使用小写字母、数字和短横线")
  .nullable();
const positive = z.number().int().positive().max(2147483647);
const dimension = z.string().trim().min(1, "请填写规格名称和值").max(32);
/** Validate shared media with the same exact canonical axis/value identities as SKU matching. */
export const sharedVariantMediaSchema = (image: typeof catalogImage) =>
  z
    .object({
      axis: dimension,
      groups: z
        .array(
          z.object({
            value: dimension,
            pictureUrl: image,
            gallery: z.array(image.refine(Boolean, "请选择有效图片")).max(30),
          }),
        )
        .max(500),
    })
    .nullable()
    .optional();
export const variantMediaSchema = sharedVariantMediaSchema(catalogImage);
export function validVariantMediaConfig(
  config: VariantMedia | null | undefined,
  variants: readonly { attributes: SkuAttribute[] }[],
) {
  if (config == null) return true;
  if (
    !variants.length ||
    !variants.every((row) => row.attributes.some((a) => a.name === config.axis))
  )
    return false;
  const values = new Set(
    variants.flatMap((row) =>
      row.attributes.filter((a) => a.name === config.axis).map((a) => a.value),
    ),
  );
  return (
    new Set(config.groups.map((g) => g.value)).size === config.groups.length &&
    config.groups.every((g) => values.has(g.value))
  );
}
const variant = z.object({
  id: positive.optional(),
  name: z.string().trim().min(1, "请填写规格简称").max(32, "规格简称不能超过32字"),
  translations: skuTranslationsSchema,
  attributes: z
    .array(z.object({ name: dimension, value: dimension }))
    .min(1, "请添加规格属性")
    .max(12),
  price: money,
  originalPrice: money.nullable(),
  costPrice: costMoney.nullable().optional(),
  pictureUrl: catalogImage.optional(),
  gallery: z.array(catalogImage.refine(Boolean, "请选择有效图片")).max(30).optional(),
  mediaOverride: z.boolean().optional(),
  stocks: z.number().int().min(0).max(2147483647),
  limits: positive.nullable(),
});
export const catalogInput = z
  .object({
    name: z.string().trim().min(1, "请填写商品名称").max(100),
    description: z.string().trim().max(4000).nullable(),
    translations: productTranslationsSchema,
    attributeTranslations: z.custom<ProductAttributeTranslations | null>().optional(),
    variantMedia: variantMediaSchema,
    slug: catalogSlug.optional(),
    pictureUrl: catalogImage.optional(),
    detailMode: z.enum(["static", "dynamic"]).optional(),
    detailTemplate: z.string().max(80).nullable().optional(),
    dynamicTabs: dynamicTabsInput.optional(),
    staticDetails: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(50),
          translations: groupTranslationsSchema,
          children: z.array(catalogImage.refine(Boolean, "请选择有效图片")).min(1).max(100),
        }),
      )
      .max(20)
      .nullable()
      .optional(),
    categoryId: positive,
    variants: z.array(variant).max(500),
  })
  .superRefine(
    (
      { variants, detailMode, detailTemplate, dynamicTabs, attributeTranslations, variantMedia },
      context,
    ) => {
      if (!validVariantMediaConfig(variantMedia, variants))
        context.addIssue({
          code: "custom",
          path: ["variantMedia"],
          message: "请选择有效且不重复的共享图库属性值",
        });
      if (
        attributeTranslations !== undefined &&
        !validateAttributeTranslations(
          attributeTranslations,
          variants.flatMap((v) => v.attributes),
        ).ok
      )
        context.addIssue({
          code: "custom",
          path: ["attributeTranslations"],
          message: "请检查规格属性多语言内容",
        });
      if (
        detailMode === "dynamic" &&
        dynamicTabs?.length &&
        primaryDynamicTab(dynamicTabs)?.pageId !== dynamicTemplateId(detailTemplate)
      )
        context.addIssue({
          code: "custom",
          path: ["dynamicTabs"],
          message: "动态详情首页关联无效",
        });
      if (detailMode === "dynamic" && !isRegisteredTemplate(detailMode, detailTemplate))
        context.addIssue({
          code: "custom",
          path: ["detailTemplate"],
          message: "请选择有效的动态展示模板",
        });
      const combinations = new Set<string>();
      const names = new Set<string>();
      const axes = variants[0]?.attributes.map((a) => a.name);
      variants.forEach((row, i) => {
        const error = (message: string) =>
          context.addIssue({ code: "custom", path: ["variants", i], message });
        if (row.originalPrice && new Decimal(row.originalPrice).lte(row.price))
          error("原价必须高于售价，或留空");
        const keys = row.attributes.map((a) => a.name);
        if (new Set(keys).size !== keys.length) error("同一规格不能重复填写属性名");
        if (JSON.stringify(keys) !== JSON.stringify(axes)) error("各行属性名称与顺序必须一致");
        const combination = JSON.stringify(row.attributes.map((a) => a.value));
        if (combinations.has(combination)) error("规格组合重复");
        if (names.has(row.name)) error("规格简称重复");
        names.add(row.name);
        combinations.add(combination);
      });
    },
  );
export type CatalogInput = z.infer<typeof catalogInput>;
export function validateCatalog(input: unknown) {
  const parsed = catalogInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue.path.at(-1));
    const row =
      issue.path[0] === "variants" && typeof issue.path[1] === "number"
        ? "第 " + (issue.path[1] + 1) + " 行："
        : "";
    const fallback: Record<string, string> = {
      categoryId: "请选有效分类",
      stocks: "库存须为非负整数",
      limits: "限购须为正整数或留空",
      price: "请填写有效售价",
      originalPrice: "请填写有效原价或留空",
      name: "请检查名称长度",
      description: "简介最多4000字",
      variants: "请检查规格行数及内容",
      attributes: "请检查规格属性",
      value: "请检查属性值",
    };
    return {
      ok: false as const,
      error:
        row +
        (/[\u4e00-\u9fff]/.test(issue.message)
          ? issue.message
          : (fallback[field] ?? "商品资料无效")),
    };
  }
  const data = parsed.data;
  if (data.attributeTranslations !== undefined) {
    const localized = validateAttributeTranslations(
      data.attributeTranslations,
      data.variants.flatMap((v) => v.attributes),
    );
    if (localized.ok) data.attributeTranslations = localized.value;
  }
  return { ok: true as const, data };
}

// 卡片起价取全部配置规格中的最低价，不因订单短暂占用库存而改写目录价格。
export function cardPrices(rows: CatalogInput["variants"]) {
  if (!rows.length) return { hasMultipleSkus: false };
  const cheapest = rows.reduce((a, b) => (new Decimal(a.price).lte(b.price) ? a : b));
  return {
    price: cheapest.price,
    originalPrice: cheapest.originalPrice,
    hasMultipleSkus: rows.length > 1,
  };
}
