"use server";
import { Result } from "@/lib/result";
import { nativeCustomizationRequest } from "@/modules/cart/customization";
import { quoteCurrentNativeSelection } from "@/modules/customization/native-checkout-selection";
export async function quoteNativeCustomizationPrice(raw: unknown) {
  const parsed = nativeCustomizationRequest.safeParse(raw);
  if (!parsed.success || parsed.data.expectedUnitPrice !== undefined)
    return Result.fail("定制报价参数无效");
  try {
    const quote = await quoteCurrentNativeSelection(parsed.data);
    if (!quote) return Result.fail("定制报价已变更，请核对设计选项");
    const { baseUnit, feePerUnit, baseTotal, feeTotal, total, unitPrice, fees } = quote;
    return Result.ok({ baseUnit, feePerUnit, baseTotal, feeTotal, total, unitPrice, fees });
  } catch {
    return Result.fail("定制报价暂不可用，请重新选择");
  }
}
