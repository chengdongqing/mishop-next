import type { CartProduct } from "@/types/product";
import { requiresNativeCustomization } from "@/modules/customization/public-product";
import { nativeCheckoutTestConfig } from "@/modules/customization/checkout-readiness";
import { revalidateNativeCheckoutSnapshot } from "@/modules/customization/native-checkout-selection";
import { CartError } from "./rules";
import { isNativeCustomization, snapshotIdentity, validCustomization } from "./customization";

/** Revalidate each host line against the current published native design and print profile.
 * The transaction separately matches these exact identities, live SKU prices,
 * quantity and immutable snapshot content. Never accepts approval from browser.
 */
export async function approveCartCustomization(lines: CartProduct[]) {
  const approved = new Map<number, { lineKey: string; snapshotIdentity: string }>();
  for (const line of lines) {
    if (!validCustomization(line.lineKey, line.customization))
      throw new CartError("个性化配置无效，请删除后重新设计");
    if (line.lineKey) {
      if (
        !line.id ||
        !line.customization ||
        !isNativeCustomization(line.customization) ||
        !nativeCheckoutTestConfig()
      )
        throw new CartError("个性化结算暂未开放，请取消选择该商品");
      if (
        !(await revalidateNativeCheckoutSnapshot({
          productId: line.productId,
          skuId: line.skuId,
          lineKey: line.lineKey,
          snapshot: line.customization,
        }))
      )
        throw new CartError("个性化设计已更新，请重新设计");
      approved.set(line.id, {
        lineKey: line.lineKey,
        snapshotIdentity: snapshotIdentity(line.customization),
      });
    } else if (await requiresNativeCustomization(line.productId, line.skuId))
      throw new CartError("该商品需要先完成个性化设计");
  }
  return approved;
}
