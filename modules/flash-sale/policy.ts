import { z } from "zod";
import { cartPrice, positiveId } from "@/modules/cart/rules";
export const sessionInput = z
  .object({
    id: positiveId.optional(),
    title: z.string().trim().min(1).max(120),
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
export function isMissingFlashTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "ER_NO_SUCH_TABLE") return true;
  return "cause" in error && error.cause !== error && isMissingFlashTable(error.cause);
}
