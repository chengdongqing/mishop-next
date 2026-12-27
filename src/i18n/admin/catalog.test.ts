import { expect, it } from "vite-plus/test";
import { createAdminT } from "./messages";
import { catalogMessages } from "./catalog";
import { catalogError } from "./catalog-errors";

it("provides four nonempty product/customer translations with stable interpolation", () => {
  for (const phrase of Object.values(catalogMessages)) {
    expect(phrase).toHaveLength(4);
    for (const entry of phrase) expect(entry.trim()).not.toBe("");
  }
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    const t = createAdminT(locale);
    const name = "User product 原始名称 {n}";
    expect(t("catalog.viewProduct", { name })).toContain(name);
    expect(t("catalog.units", { n: 42 })).toContain("42");
    expect(t("catalog.confirmPublication", { action: t("catalog.publish"), name })).toContain(name);
  }
  expect(createAdminT("en")("catalog.grid")).toBe("Grid view");
  expect(createAdminT("ar")("catalog.grid")).toBe("عرض شبكي");
  expect(createAdminT("zh-TW")("catalog.importProduct")).toBe("匯入商品");
  expect(catalogError(createAdminT("en"), "第 2 行：价格必须大于零")).toBe(
    "Row 2: Price must be greater than zero",
  );
  expect(catalogError(createAdminT("zh-CN"), "第 2 行：价格必须大于零")).toBe(
    "第 2 行：价格必须大于零",
  );
  expect(catalogError(createAdminT("en"), "Unknown backend error 123")).toBe(
    "Unknown backend error 123",
  );
});
