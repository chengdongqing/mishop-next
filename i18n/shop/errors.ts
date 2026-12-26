import type { ShopKey, createShopT } from "./messages";
const known: Record<string, ShopKey> = {
  商品已下架: "shop.productRemoved",
  "商品规格已变化，请删除后重新选择": "shop.skuAttributeChanged",
  商品数量无效: "shop.invalidQuantity",
  商品加入购物车数量超过限购数: "shop.limitExceeded",
  商品库存不足: "shop.stockInsufficient",
  个性化结算暂未开放: "shop.customCheckoutOff",
  "个性化结算暂未开放，请取消选择或删除": "shop.customCheckoutOffRemove",
  "个性化设计已更新，请重新设计": "shop.customUpdated",
  "个性化配置已损坏，请删除后重新设计": "shop.customDamaged",
  商品不存在: "shop.notFoundProduct",
  "定制绑定配置不可用，请联系管理员": "shop.customConfigError",
  该商品需要先完成个性化设计: "shop.customRequired",
  商品或数量无效: "shop.invalidProductQuantity",
  个性化设计参数无效: "shop.invalidCustomizationParams",
  "个性化设计无效，请重新设计": "shop.invalidCustomization",
  购物车参数无效: "shop.invalidCart",
  访客购物车不能同步个性化商品: "shop.guestCustomization",
  "定制示意，非印刷文件": "shop.customDiagramNote",
  不支持表情符号: "shop.noEmoji",
  该规格暂时缺货: "shop.skuOut",
};
/** Map known server validation messages; unknown details stay unchanged. */
export function localizeShopError(t: ReturnType<typeof createShopT>, message: string) {
  return known[message] ? t(known[message]) : message;
}
