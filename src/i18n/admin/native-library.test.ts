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
  expect(createAdminT("en")("nativeLibrary.designLibrary")).toBe("Artworks");
  expect(createAdminT("en")("nav.artworks")).toBe("Artworks");
  expect(createAdminT("en")("binding.library")).toBe("Go to Artworks");
  expect(createAdminT("en")("nativeLibrary.createDesign")).toBe("Create design");
  expect(createAdminT("zh-CN")("nav.artworks")).toBe("设计库");
  expect(createAdminT("en")("nav.customizedProducts")).toBe("Campaigns");
  expect(createAdminT("en")("binding.back")).toBe("← Campaigns");
  expect(createAdminT("en")("binding.addProduct")).toBe("Create campaign");
  expect(createAdminT("en")("binding.meta")).toBe("Campaigns · Customization");
  expect(createAdminT("zh-CN")("nav.customizedProducts")).toBe("定制商品");
  expect(createAdminT("en")("binding.editMockup")).toBe("Edit Mockup");
  expect(createAdminT("en")("binding.mockupEditor")).toBe("Mockup Editor");
  expect(createAdminT("en")("binding.removeMockup")).toBe("Remove Mockup");
  expect(createAdminT("en")("binding.configurePrintAreaFirst")).toContain("Edit the mockup");
  expect(createAdminT("zh-CN")("binding.editMockup")).toBe("编辑模型");
  expect(createAdminT("zh-TW")("nativeLibrary.fontCategories")).toBe("字型類別");
  expect(createAdminT("ar")("nativeLibrary.designLibrary")).toBe("مكتبة التصاميم");
});
