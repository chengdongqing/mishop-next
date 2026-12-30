import { expect, it } from "vite-plus/test";
import { normalizeCurrencyDisplaySymbol, formatCny } from "./currency";
it("normalizes renminbi display aliases without changing other stored currencies", () => {
  for (const value of ["CN¥", "CN￥", "CNY", "RMB", "￥", "¥", "CNY ¥", "¥ CN", "\u200fCN¥"]) {
    expect(normalizeCurrencyDisplaySymbol(value)).toBe("¥");
  }
  for (const value of ["USD", "$", "€", "JPY", "JP¥", "HK$", "£", "AED"]) {
    expect(normalizeCurrencyDisplaySymbol(value)).toBe(value);
  }
  expect(normalizeCurrencyDisplaySymbol(undefined)).toBeUndefined();
});
it("keeps RTL literals intact by changing currency parts only", () => {
  const expected = new Intl.NumberFormat("ar", {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
    .formatToParts(-1234.5)
    .map((p) => (p.type === "currency" ? "¥" : p.value))
    .join("");
  expect(formatCny("ar", -1234.5, { minimumFractionDigits: 0, maximumFractionDigits: 2 })).toBe(
    expected,
  );
});
