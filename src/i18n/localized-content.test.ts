import { expect, it } from "vite-plus/test";
import {
  canonicalContentLocale,
  localizedText,
  localizedContent,
  normalizeLocalizedTextTranslations,
  normalizeLocalizedContentTranslations,
  validateLocalizedContentTranslations,
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
  equalLocalizedContentTranslations,
  type LocalizedContentTranslations,
} from "./localized-content";

it("resolves exact canonical languages, preserves the default and skips blank translations", () => {
  expect(canonicalContentLocale("ZH-tw")).toBe("zh-TW");
  expect(canonicalContentLocale("fr")).toBeUndefined();
  const original = "中文\n默认";
  const values = { en: "English", ar: "  ", "zh-TW": "繁體" };
  expect(localizedText(original, values, "en")).toBe("English");
  expect(localizedText(original, values, "zh-TW")).toBe("繁體");
  expect(localizedText(original, values, "ar")).toBe(original);
  expect(localizedText(original, values, "zh-CN")).toBe(original);
  expect(localizedText(original, { "zh-CN": "stale", en: "English" }, "zh-CN")).toBe(original);
  expect(normalizeLocalizedTextTranslations({ "zh-CN": "stale", en: "English" })).toEqual({
    en: "English",
  });
  expect(
    normalizeLocalizedContentTranslations({ "zh-CN": { name: "stale" }, en: { name: "English" } }),
  ).toEqual({ en: { name: "English" } });
  expect(
    validateLocalizedContentTranslations({ "zh-CN": { name: "stale" }, en: { name: "English" } }, [
      "name",
    ]),
  ).toEqual({ ok: true, value: { en: { name: "English" } } });
  expect(localizedText(original, values, "fr")).toBe(original);
  expect(localizedText(null, values, "ar")).toBe("");
  expect(
    normalizeLocalizedTextTranslations({ en: "  Keep formatting\n", unknown: "x", ar: " " }),
  ).toEqual({ en: "  Keep formatting\n" });
});
it("updates only the selected field of a per-row translation map, leaves other fields/languages untouched", () => {
  const row: LocalizedContentTranslations<"name" | "description"> = {
    en: { name: "Old", description: "Keep" },
    ar: { name: "العربية", description: "وصف" },
    "zh-TW": { description: "繁體" },
  };
  expect(getLocalizedFieldTranslations(row, "name")).toEqual({ en: "Old", ar: "العربية" });
  const next = setLocalizedFieldTranslations(row, "name", { en: "New", "zh-TW": "新名" });
  expect(next).toEqual({
    en: { name: "New", description: "Keep" },
    ar: { description: "وصف" },
    "zh-TW": { name: "新名", description: "繁體" },
  });
  expect(row.en?.name).toBe("Old");
  expect(localizedContent("默认", next, "description", "ar")).toBe("وصف");
  expect(localizedContent("默认", next, "name", "ar")).toBe("默认");
});
it("normalizes locale/field ordering and rejects invalid shape, unknown fields, locale collisions and too-long strings", () => {
  const fields = ["name", "description"] as const;
  expect(
    equalLocalizedContentTranslations(
      { ar: { description: "A" }, en: { name: "N", description: "D" } },
      { en: { description: "D", name: "N" }, ar: { description: "A" } },
      fields,
    ),
  ).toBe(true);
  expect(
    Object.keys(
      normalizeLocalizedContentTranslations({
        ar: { name: "A" },
        en: { name: "E" },
        "zh-tw": { name: "T" },
      }),
    ),
  ).toEqual(["zh-TW", "en", "ar"]);
  expect(validateLocalizedContentTranslations(null, fields)).toEqual({ ok: true, value: {} });
  expect(
    validateLocalizedContentTranslations({ en: { name: "\n", description: null } }, fields),
  ).toEqual({ ok: true, value: {} });
  expect(validateLocalizedContentTranslations({ fr: { name: "F" } }, fields)).toEqual({
    ok: false,
    error: "locale",
  });
  expect(
    validateLocalizedContentTranslations({ en: { name: "E" }, EN: { name: "F" } }, fields),
  ).toEqual({ ok: false, error: "locale" });
  expect(validateLocalizedContentTranslations({ en: { other: "E" } }, fields)).toEqual({
    ok: false,
    error: "field",
  });
  expect(validateLocalizedContentTranslations({ en: [] }, fields)).toEqual({
    ok: false,
    error: "shape",
  });
  expect(validateLocalizedContentTranslations({ en: { name: 42 } }, fields)).toEqual({
    ok: false,
    error: "text",
  });
  expect(
    validateLocalizedContentTranslations({ en: { name: "123" } }, fields, { name: 2 }),
  ).toEqual({ ok: false, error: "length" });
  expect(
    normalizeLocalizedContentTranslations(
      JSON.parse('{"en":{"constructor":"oops","name":"OK","__proto__":"bad"}}'),
    ),
  ).toEqual({ en: { name: "OK" } });
});
