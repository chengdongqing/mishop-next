import { describe, expect, it } from "vite-plus/test";
import { formatQuantity, formatExactCny } from "./quantity";

describe("localized quantities", () => {
  it("uses locale-aware counts and singular/plural", () => {
    expect(formatQuantity("en", 58, "item")).toBe("58 items");
    expect(formatQuantity("en", 1, "item")).toBe("1 item");
    expect(formatQuantity("en", 1, "person")).toBe("1 person");
    expect(formatQuantity("zh-CN", 58, "item")).toBe("58件");
    expect(formatQuantity("zh-TW", 1, "order")).toBe("1筆");
    expect(formatQuantity("zh-CN", 0, "view")).toBe("0次");
    expect(formatQuantity("zh-TW", 2, "view")).toBe("2次");
    expect(formatQuantity("en", 2, "view")).toBe("2 views");
    expect(formatQuantity("ar", 3, "item")).toBe(new Intl.NumberFormat("ar").format(3) + " عناصر");
    expect(formatQuantity("ar", 58, "item")).toBe(
      new Intl.NumberFormat("ar").format(58) + " عنصرًا",
    );
  });
});

it("uses the narrow CNY symbol in administrative totals without changing currency precision", () => {
  expect(formatQuantity("en", 1234.5, "cny")).toBe("¥1,234.50");
  for (const locale of ["zh-CN", "zh-TW", "ar"]) {
    expect(formatQuantity(locale, 1234.5, "cny")).toBe(
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "CNY",
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(1234.5)
        .map((part) => (part.type === "currency" ? "¥" : part.value))
        .join(""),
    );
  }
});

it("preserves zero, negative amounts, locale separators and DECIMAL precision", () => {
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    for (const value of [0, -1234.5, 1234.5]) {
      const expected = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "CNY",
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(value)
        .map((p) => (p.type === "currency" ? "¥" : p.value))
        .join("");
      expect(formatQuantity(locale, value, "cny")).toBe(expected);
      expect(formatExactCny(locale, String(value))).toBe(expected);
    }
  }
  expect(formatExactCny("en", "999999999999999999.99")).toBe("¥999,999,999,999,999,999.99");
});
