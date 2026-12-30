import { translationSchema } from "@/modules/admin/content-translations";
import { z } from "zod";
import { cartPrice, positiveId } from "@/modules/cart/rules";
export const sessionInput = z
  .object({
    id: positiveId.optional(),
    title: z.string().trim().min(1).max(120),
    expectedTitle: z.string().optional(),
    translations: translationSchema(["title"] as const, { title: 120 }),
    expectedTranslations: translationSchema(["title"] as const, { title: 120 }),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    enabled: z.boolean(),
    items: z
      .array(
        z.object({
          skuId: positiveId,
          price: cartPrice,
          capacity: z.number().int().min(1).max(1000000),
          perUserLimit: z.number().int().min(1).max(100).nullable(),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine((x) => Date.parse(x.endsAt) > Date.parse(x.startsAt), "Invalid time range")
  .refine((x) => new Set(x.items.map((i) => i.skuId)).size === x.items.length, "Duplicate SKU");
export { isMissingMysqlTable as isMissingFlashTable } from "@/infrastructure/mysql-errors";
