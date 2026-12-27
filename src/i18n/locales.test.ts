import { expect, it } from "vite-plus/test";
import {
  detectBrowserLocale,
  parseLocalePreference,
  resolveLocale,
  localeDirection,
  supportedLocales,
  languageOptions,
} from "./locales";
import defaultMessages from "./messages/zh-CN.json";
it("浏览器语言按质量排序并匹配中英文、阿拉伯语与中文地区", () => {
  expect(detectBrowserLocale("fr-FR,en-US;q=0.8,zh-CN;q=0.9")).toBe("zh-CN");
  expect(detectBrowserLocale("zh-Hant-HK,en;q=0.8")).toBe("zh-TW");
  expect(detectBrowserLocale("zh-HK")).toBe("zh-TW");
  expect(detectBrowserLocale("zh-Hans-SG")).toBe("zh-CN");
  expect(detectBrowserLocale("ar-SA,en;q=0.5")).toBe("ar");
  expect(detectBrowserLocale("en-GB")).toBe("en");
  expect(detectBrowserLocale("fr-FR,*;q=0.3")).toBe("zh-CN");
  expect(detectBrowserLocale("zh-TW;q=0,en-GB;q=1")).toBe("en");
});
it("手动选择优先, 跟随系统按浏览器; 无效/缺省偏好回到自动", () => {
  expect(resolveLocale("zh-TW", "en-US")).toBe("zh-TW");
  expect(resolveLocale("system", "en-US")).toBe("en");
  expect(parseLocalePreference(undefined)).toBe("system");
  expect(parseLocalePreference("invalid")).toBe("system");
  expect(parseLocalePreference("ar")).toBe("ar");
});

it("retired language is not selectable, old preference falls safely to simplified Chinese and Arabic retains RTL", () => {
  expect(supportedLocales).toEqual(["zh-CN", "zh-TW", "en", "ar"]);
  expect(languageOptions.map((option) => option.key)).toEqual(supportedLocales);
  expect(resolveLocale(parseLocalePreference("ug"), "en-US")).toBe("zh-CN");
  expect(parseLocalePreference("ug-CN")).toBe("zh-CN");
  expect(detectBrowserLocale("ug-CN,en;q=0.8")).toBe("en");
  expect(localeDirection("ar")).toBe("rtl");
});

it.each(supportedLocales)("%s has the complete request message keys", async (locale) => {
  const { default: messages } = await import(`./messages/${locale}.json`);
  const shape = (pack: unknown) =>
    JSON.parse(
      JSON.stringify(pack, (_key, value: unknown) => (typeof value === "string" ? "" : value)),
    );
  expect(shape(messages)).toEqual(shape(defaultMessages));
});
