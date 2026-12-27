import Decimal from "decimal.js";
import { z } from "zod";
import type { CustomizationSnapshot } from "@/types/customization";
const money = z.string().regex(/^\d{1,8}\.\d{2}$/),
  id = z.number().int().positive().safe();
const feeLine = z
  .object({
    kind: z.enum(["template", "option", "text"]),
    artworkId: id,
    templateId: id,
    layerId: id.optional(),
    optionId: id.optional(),
    label: z.string().max(200),
    perUnit: money,
    total: money,
  })
  .strict();
export const nativeFeeSnapshotSchema = z
  .object({
    v: z.literal(1),
    currency: z.literal("CNY"),
    feePerUnit: money,
    fees: z.array(feeLine).max(500),
  })
  .strict()
  .superRefine((x, ctx) => {
    if (
      x.fees.some(
        (f) => !new Decimal(f.perUnit).isPositive() || !new Decimal(f.perUnit).eq(f.total),
      ) ||
      !x.fees.reduce((sum, f) => sum.plus(f.perUnit), new Decimal(0)).eq(x.feePerUnit)
    )
      ctx.addIssue({ code: "custom", message: "Invalid native fee breakdown" });
  });
export type NativeFeeSnapshot = z.infer<typeof nativeFeeSnapshotSchema>;
export function nativeFeePerUnit(snapshot: CustomizationSnapshot | null | undefined) {
  const value = snapshot?.production?.pricing;
  if (value === undefined) return "0.00";
  if (snapshot?.production?.kind !== "mishop.native-checkout")
    throw Error("Unexpected customization pricing");
  return nativeFeeSnapshotSchema.parse(value).feePerUnit;
}
export function nativeUnitPrice(base: string, snapshot: CustomizationSnapshot | null | undefined) {
  const fee = nativeFeePerUnit(snapshot);
  if (fee === "0.00") return base;
  const price = new Decimal(base).plus(fee);
  if (!price.isFinite() || price.isNegative() || price.gt("99999999.99"))
    throw Error("Native unit price exceeds bounds");
  return price.toFixed(2);
}
