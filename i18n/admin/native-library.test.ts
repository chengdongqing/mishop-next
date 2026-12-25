import { expect, it } from "vite-plus/test";
import { createAdminT } from "./messages";
import { nativeLibraryMessages } from "./native-library";

it("localizes the native design and resources library with four nonempty locale variants", () => {
  for (const entry of Object.values(nativeLibraryMessages)) {
    expect(entry).toHaveLength(4);
    for (const value of entry) expect(value.trim()).not.toBe("");
  }
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    const t = createAdminT(locale);
    const name = "Original customer design 名称 {n}";
    expect(t("nativeLibrary.openDesign", { name })).toContain(name);
    expect(t("nativeLibrary.totalDesigns", { n: 42 })).toContain("42");
    const progress = t("nativeLibrary.assetsProgress", { processed: 12, total: 30, succeeded: 11 });
    expect(progress).toContain("12");
    expect(progress).toContain("30");
    expect(progress).toContain("11");
  }
  expect(createAdminT("en")("nativeLibrary.designLibrary")).toBe("Design library");
  expect(createAdminT("zh-TW")("nativeLibrary.fontCategories")).toBe("字型類別");
  expect(createAdminT("ar")("nativeLibrary.designLibrary")).toBe("مكتبة التصاميم");
});
