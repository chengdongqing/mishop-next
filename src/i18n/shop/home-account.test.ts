import { expect, it } from "vite-plus/test";
import { homeAccountMessages } from "./home-account";
import { createShopT } from "./messages";
it("home, footer, addresses and account messages have all four locales with safe interpolation", () => {
  for (const entry of Object.values(homeAccountMessages)) {
    expect(entry).toHaveLength(4);
    for (const value of entry) expect(value.trim()).not.toBe("");
  }
  const userName = "Customer 李四 <name>";
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    const t = createShopT(locale);
    expect(t("shopHome.editAddressFor", { name: userName })).toContain(userName);
    expect(t("shopHome.heroSlide", { n: 7 })).toContain("7");
    expect(t("shopHome.legalFirst")).toContain("110507");
  }
  expect(createShopT("en")("shopHome.shippingAddresses")).toBe("Shipping addresses");
  expect(createShopT("zh-TW")("shopHome.shippingAddresses")).toBe("收貨地址");
  expect(createShopT("ar")("shopHome.shippingAddresses")).toBe("عناوين الشحن");
});
