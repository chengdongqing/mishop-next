import { parseLocale } from "../locales";

export type QuantityUnit =
  | "item"
  | "order"
  | "person"
  | "sku"
  | "second"
  | "minute"
  | "event"
  | "view"
  | "cny";
const units = {
  item: ["件", "件", "item", "items", "عنصر", "عنصران", "عناصر", "عنصرًا"],
  order: ["笔", "筆", "order", "orders", "طلب", "طلبان", "طلبات", "طلبًا"],
  person: ["人", "人", "person", "people", "شخص", "شخصان", "أشخاص", "شخصًا"],
  sku: [" 个 SKU", " 個 SKU", "SKU", "SKUs", "وحدة SKU", "وحدتا SKU", "وحدات SKU", "وحدة SKU"],
  second: ["秒", "秒", "second", "seconds", "ثانية", "ثانيتان", "ثوانٍ", "ثانية"],
  minute: ["分", "分", "minute", "minutes", "دقيقة", "دقيقتان", "دقائق", "دقيقة"],
  event: ["次", "次", "event", "events", "حدث", "حدثان", "أحداث", "حدثًا"],
  view: ["次浏览", "次瀏覽", "view", "views", "مشاهدة", "مشاهدتان", "مشاهدات", "مشاهدة"],
} as const;

export function formatQuantity(locale: string, count: number, unit: QuantityUnit): string {
  const lang = parseLocale(locale);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(count);
  if (unit === "cny")
    return new Intl.NumberFormat(lang, {
      style: "currency",
      currency: "CNY",
      currencyDisplay: "narrowSymbol",
    }).format(count);
  const words = units[unit];
  if (lang === "zh-CN" || lang === "zh-TW") return number + words[lang === "zh-TW" ? 1 : 0];
  if (lang === "en") return number + " " + words[count === 1 ? 2 : 3];
  const category = new Intl.PluralRules(lang).select(count);
  const index =
    category === "two"
      ? 5
      : category === "few" || category === "zero"
        ? 6
        : category === "many"
          ? 7
          : 4;
  return number + " " + words[index];
}

/** Preserve DECIMAL monetary strings, including cents beyond Number's safe integer range. */
export function formatExactCny(locale: string, value: string) {
  return new Intl.NumberFormat(parseLocale(locale), {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value as unknown as number);
}
