import { expiredCheckout, changedCheckout } from "@/modules/cart/checkout-feedback";
import { cartIdentityPending } from "@/modules/cart/rules";
import { flashError } from "@/i18n/flash-sale/messages";
import type { ShopKey, createShopT } from "./messages";
const known: Record<string, ShopKey> = {
  订单无法从列表移除: "shop.orderDeleteDenied",
  "该订单有进行中的售后申请，暂不能移除": "shop.orderDeleteActiveAfterSale",
  "移除订单失败，请稍后重试": "shop.orderDeleteFailed",
  [expiredCheckout]: "shop.flashExpiredCheckout",
  [changedCheckout]: "shop.flashChangedCheckout",
  新品尚未开售: "shop.launchBlocked",
  新品首发已暂停: "shop.launchPaused",
  "新品抢购请求较多，请稍后重试": "shop.launchBusy",
  商品已下架: "shop.productRemoved",
  "规格已失效，请移除": "shop.skuDeleted",
  "商品规格已变化，请删除后重新选择": "shop.skuAttributeChanged",
  商品数量无效: "shop.invalidQuantity",
  [cartIdentityPending]: "shop.cartIdentityPending",
  商品加入购物车数量超过限购数: "shop.limitExceeded",
  商品库存不足: "shop.stockInsufficient",
  请选择要结算的商品: "shop.checkoutNoSelection",
  "结算商品已变化，请刷新后重试": "shop.checkoutRetry",
  "结算暂不可用，请稍后重试": "shop.checkoutTemporarilyUnavailable",
  "个性化配置无效，请删除后重新设计": "shop.customDamaged",
  "个性化结算暂未开放，请取消选择该商品": "shop.customCheckoutOffRemove",
  "个性化设计版本已更新，请刷新重试": "shop.nativeCheckoutVersion",
  "个性化效果图生成失败，请重新预览": "shop.effectPreviewFailed",
  "个性化设计已变化，请重新预览": "shop.effectPreviewChanged",
  "个性化效果图请求过多，请稍后重试": "shop.effectPreviewBusy",
  "请核对必填项、文字长度或可选资源": "shop.nativeCheckoutSelection",
  "上传图片未通过校验，请重新上传": "shop.nativeCheckoutUpload",
  "定制报价已变化，请重新确认": "shop.nativeCheckoutFee",
  "定制价格已变化，请重新确认报价": "shop.nativeCheckoutFee",
  "个性化商品无法加入购物车，请重新设计": "shop.nativeCheckoutUnavailable",
  交接暂不支持该定制字段: "shop.nativeCheckoutSelection",
  "商品定制已取消发布，请重新设计": "shop.nativeCheckoutVersion",
  "个性化配置已变化，请重新设计": "shop.nativeCheckoutVersion",
  "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家":
    "shop.nativeCheckoutPrintResolution",
  "当前设计效果尚未通过印刷验证，请联系商家": "shop.nativeCheckoutPrintUnverified",
  "定制服务暂不可用，请稍后重试": "shop.nativeCheckoutUnavailable",
  请等待图片上传完成: "shop.nativeCheckoutUploadPending",
  设计尚未加载: "shop.livePurchaseLoading",
  "商品规格已变化，请重新打开设计": "shop.customUpdated",
  定制报价参数无效: "shop.invalidCustomizationParams",
  "定制报价已变更，请核对设计选项": "shop.customQuoteChanged",
  "定制报价暂不可用，请重新选择": "shop.customQuoteUnavailable",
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
  "访客定制已过期，请重新设计": "shop.guestCustomizationExpired",
  购物车商品数量超出限制: "shop.cartItemsLimit",
  "定制示意，非印刷文件": "shop.customDiagramNote",
  不支持表情符号: "shop.noEmoji",
  该规格暂时缺货: "shop.skuOut",
};
/** Map known server validation messages; unknown details stay unchanged. */
export function localizeShopError(
  t: ReturnType<typeof createShopT>,
  message: string,
  locale?: string,
) {
  if (
    locale &&
    [
      "闪购活动未开始或已结束",
      "闪购价格已变化，请重新确认",
      "闪购活动库存不足",
      "超出闪购限购数量",
    ].includes(message)
  )
    return flashError(locale, message);
  return known[message] ? t(known[message]) : message;
}

/** Buyer-facing native checkout only exposes curated validation messages. Raw
 * exceptions from the transport, database, or internal renderer remain private. */
export function localizeNativeCheckoutError(t: ReturnType<typeof createShopT>, message: string) {
  return Object.hasOwn(known, message) ? t(known[message]) : t("shop.nativeCheckoutUnavailable");
}

export function localizeBuyerUploadError(t: ReturnType<typeof createShopT>, code: string) {
  const keys: Record<string, ShopKey> = {
    upload_auth: "shop.buyerUploadAuth",
    upload_request: "shop.nativeCheckoutUpload",
    upload_format: "shop.buyerUploadFormat",
    upload_size: "shop.buyerUploadSize",
    upload_crop: "shop.buyerUploadCrop",
    upload_minimum: "shop.buyerUploadMinimum",
    upload_quota: "shop.buyerUploadQuota",
    upload_design: "shop.buyerUploadDesign",
    upload_storage: "shop.buyerUploadStorage",
  };
  return t(Object.hasOwn(keys, code) ? keys[code] : "shop.buyerUploadStorage");
}

/** Checkout-read issues use curated storefront language, including five-locale
 * flash-sale diagnostics; unexpected exception text is never rendered. */
export function localizeCheckoutIssue(t: ReturnType<typeof createShopT>, message: string) {
  if (message === "闪购活动未开始或已结束") return t("shop.flashExpiredCheckout");
  if (message === "闪购价格已变化，请重新确认") return t("shop.flashChangedCheckout");
  if (message === "闪购活动库存不足") return t("shop.checkoutFlashStock");
  if (message === "超出闪购限购数量") return t("shop.checkoutFlashLimit");
  return Object.hasOwn(known, message)
    ? t(known[message])
    : t("shop.checkoutTemporarilyUnavailable");
}
