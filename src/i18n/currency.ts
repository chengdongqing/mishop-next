import { parseLocale } from "./locales";

export const RMB_SYMBOL = "¥";
type DisplayOptions = Pick<
  Intl.NumberFormatOptions,
  "minimumFractionDigits" | "maximumFractionDigits" | "useGrouping"
>;

/** Display only: ICU/browser locales disagree about CNY's narrow symbol
 * (¥, ￥, CN¥ or CNY). Replace just the currency part, keeping localized
 * digits, separators, sign and bidi literals. Pass DECIMAL strings directly
 * to Intl to avoid rounding them through Number before formatting. */
export function formatCny(
  locale: string,
  amount: string | number,
  options: DisplayOptions = {},
): string {
  return new Intl.NumberFormat(parseLocale(locale), {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    ...options,
  })
    .formatToParts(amount as number)
    .map((part) => (part.type === "currency" ? RMB_SYMBOL : part.value))
    .join("");
}

/** Customization resources may supply a display symbol rather than a
 * monetary value. Normalize renminbi aliases only; other currencies and
 * stored/payment provider currency codes are not changed. */
export function normalizeCurrencyDisplaySymbol<T extends string | null | undefined>(
  symbol: T,
): string | Extract<T, null | undefined> {
  if (symbol == null) return symbol as Extract<T, null | undefined>;
  const token = symbol.replace(/[\s\u061c\u200e\u200f\u2066-\u2069]/gu, "");
  return /^(?:[¥￥]|(?:CN|CNY|RMB)(?:[¥￥])?|[¥￥](?:CN|CNY|RMB))$/i.test(token)
    ? RMB_SYMBOL
    : symbol;
}
