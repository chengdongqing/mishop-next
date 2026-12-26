import { expect, it } from "vite-plus/test";
import { editorMessages } from "./editor";
import { editorExtraMessages } from "./editor-extra";
import { createAdminT, adminMessages } from "./messages";
import { parseLocale, localeDirection } from "../locales";
it("four explicit language strings for every typed admin and native editor key", () => {
  const editor = { ...editorMessages, ...editorExtraMessages };
  expect(Object.keys(editor).length).toBeGreaterThan(465);
  for (const [key, tuple] of Object.entries({ ...adminMessages, ...editor })) {
    expect(tuple.length, key).toBe(4);
    expect(
      tuple.every((value) => typeof value === "string" && value.trim().length > 0),
      key,
    ).toBe(true);
  }
  expect(editor["显示网格"][2]).toBe("Show grid");
  expect(editor["条件设置"][3]).toBe("الشروط");
  expect(createAdminT("zh-TW")("nav.customization")).toBe("商品客製");
  expect(createAdminT("en")("nav.heading")).toBe("Admin modules");
  expect(createAdminT("ar")("nav.workspace")).toBe("مساحة العمل");
  expect(parseLocale("unknown")).toBe("zh-CN");
  expect(parseLocale("ug")).toBe("zh-CN");
  expect(localeDirection("ar")).toBe("rtl");
  expect(localeDirection("en")).toBe("ltr");
});
