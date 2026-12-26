import { expect, it } from "vite-plus/test";
import { localizeNativeCheckoutError, localizeShopError, localizeBuyerUploadError } from "./errors";
import { createShopT, type ShopKey } from "./messages";

const messages: Record<string, ShopKey> = {
  "个性化设计版本已更新，请刷新重试": "shop.nativeCheckoutVersion",
  "请核对必填项、文字长度或可选资源": "shop.nativeCheckoutSelection",
  "上传图片未通过校验，请重新上传": "shop.nativeCheckoutUpload",
  "定制报价已变化，请重新确认": "shop.nativeCheckoutFee",
  "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家":
    "shop.nativeCheckoutPrintResolution",
  "当前设计效果尚未通过印刷验证，请联系商家": "shop.nativeCheckoutPrintUnverified",
  "定制服务暂不可用，请稍后重试": "shop.nativeCheckoutUnavailable",
  请等待图片上传完成: "shop.nativeCheckoutUploadPending",
};

it.each(["zh-CN", "zh-TW", "en", "ar"])(
  "localizes buyer image failures without leaking internal errors: %s",
  (locale) => {
    const t = createShopT(locale);
    expect(localizeBuyerUploadError(t, "upload_crop")).toBe(t("shop.buyerUploadCrop"));
    expect(localizeBuyerUploadError(t, "upload_format")).toBe(t("shop.buyerUploadFormat"));
    expect(localizeBuyerUploadError(t, "upload_quota")).toBe(t("shop.buyerUploadQuota"));
    expect(localizeBuyerUploadError(t, "unexpected internal SQL")).toBe(
      t("shop.buyerUploadStorage"),
    );
  },
);

it.each(["zh-CN", "zh-TW", "en", "ar"])(
  "localizes the safe categorized native checkout messages: %s",
  (locale) => {
    const t = createShopT(locale);
    const localized = Object.entries(messages).map(([message, key]) => {
      const result = localizeShopError(t, message, locale);
      expect(result).toBe(t(key));
      expect(localizeNativeCheckoutError(t, message)).toBe(result);
      expect(result).not.toBe("");
      if (locale !== "zh-CN") expect(result).not.toBe(message);
      return result;
    });
    expect(new Set(localized).size).toBe(Object.keys(messages).length);
  },
);

it("distinguishes insufficient print resolution from invalid choices, not generic design failure", () => {
  const t = createShopT("en");
  expect(
    localizeShopError(t, "设计图片分辨率不足，无法满足印刷尺寸，请调整图片或联系商家", "en"),
  ).toContain("resolution");
  expect(localizeShopError(t, "请核对必填项、文字长度或可选资源", "en")).toContain(
    "required fields",
  );
});

it("hides unclassified internal exceptions from the buyer", () => {
  const t = createShopT("en");
  expect(localizeNativeCheckoutError(t, "SQL private fixture /files/private.png")).toBe(
    t("shop.nativeCheckoutUnavailable"),
  );
  expect(localizeNativeCheckoutError(t, "定制价格已变化，请重新确认报价")).toBe(
    t("shop.nativeCheckoutFee"),
  );
});
