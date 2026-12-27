import { describe, expect, it } from "vite-plus/test";
import { formatQuantity } from "./quantity";

describe("localized quantities", () => {
  it("uses locale-aware counts and singular/plural", () => {
    expect(formatQuantity("en", 58, "item")).toBe("58 items");
    expect(formatQuantity("en", 1, "item")).toBe("1 item");
    expect(formatQuantity("en", 1, "person")).toBe("1 person");
    expect(formatQuantity("zh-CN", 58, "item")).toBe("58件");
    expect(formatQuantity("zh-TW", 1, "order")).toBe("1筆");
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
      }).format(1234.5),
    );
  }
});
