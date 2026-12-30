import type { LocalizedContentTranslations } from "@/i18n/localized-content";
import Decimal from "decimal.js";
import type { AdminFlashSession } from "@/modules/flash-sale/admin";
import type { FlashCatalogSku } from "@/modules/flash-sale/admin-catalog";
import { cartPrice } from "@/modules/cart/rules";
export type EventStatus = "active" | "upcoming" | "ended" | "disabled";
export type DraftItem = {
  skuId: number;
  price: string;
  capacity: number | null;
  perUserLimit: number | null;
  reserved: number;
  existing: boolean;
};
export type FlashDraft = {
  id?: number;
  title: string;
  translations?: LocalizedContentTranslations<"title"> | null;
  expectedTranslations?: LocalizedContentTranslations<"title"> | null;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  items: DraftItem[];
};
export const eventStatus = (
  session: Pick<AdminFlashSession, "enabled" | "startsAt" | "endsAt">,
  now: number,
): EventStatus =>
  !session.enabled
    ? "disabled"
    : now >= Date.parse(session.endsAt)
      ? "ended"
      : now < Date.parse(session.startsAt)
        ? "upcoming"
        : "active";
export function toDraft(session: AdminFlashSession): FlashDraft {
  return {
    ...session,
    expectedTranslations: session.translations ?? {},
    items: session.items.map((i) => ({
      skuId: i.skuId,
      price: i.price,
      capacity: i.capacity,
      perUserLimit: i.perUserLimit,
      reserved: i.reserved,
      existing: true,
    })),
  };
}
export function eligibilityForEvent(
  option: Pick<FlashCatalogSku, "eligibility" | "launchStatus" | "launchStartsAt">,
  startsAt: string,
) {
  if (option.eligibility !== "eligible") return option.eligibility;
  if (option.launchStatus === "paused") return "launchPaused" as const;
  if (
    option.launchStatus === "scheduled" &&
    (!option.launchStartsAt ||
      !Number.isFinite(Date.parse(option.launchStartsAt)) ||
      !Number.isFinite(Date.parse(startsAt)) ||
      Date.parse(option.launchStartsAt) > Date.parse(startsAt))
  )
    return "launchFuture" as const;
  return "eligible" as const;
}
export function addVariants(draft: FlashDraft, variants: FlashCatalogSku[]): FlashDraft {
  const known = new Set(draft.items.map((i) => i.skuId));
  const additions: DraftItem[] = [];
  for (const option of variants) {
    if (
      eligibilityForEvent(option, draft.startsAt) !== "eligible" ||
      known.has(option.skuId) ||
      draft.items.length + additions.length >= 100
    )
      continue;
    known.add(option.skuId);
    additions.push({
      skuId: option.skuId,
      price: "",
      capacity: 1,
      perUserLimit: 1,
      reserved: 0,
      existing: false,
    });
  }
  return { ...draft, items: [...draft.items, ...additions] };
}
export function removeVariant(draft: FlashDraft, skuId: number) {
  return { ...draft, items: draft.items.filter((i) => i.skuId !== skuId || i.existing) };
}
type RowErrors = {
  price?: "priceValidation" | "belowRegular";
  capacity?: "quotaValidation";
  limit?: "limitValidation";
  eligible?: "cannotEnable";
};
export function draftError(draft: FlashDraft, options: ReadonlyMap<number, FlashCatalogSku>) {
  const name = !draft.title.trim() || draft.title.trim().length > 120;
  const dates =
    !Number.isFinite(Date.parse(draft.startsAt)) ||
    !Number.isFinite(Date.parse(draft.endsAt)) ||
    Date.parse(draft.endsAt) <= Date.parse(draft.startsAt);
  const items = !draft.items.length || draft.items.length > 100;
  const rows = new Map<number, RowErrors>();
  for (const item of draft.items) {
    const option = options.get(item.skuId),
      error: RowErrors = {};
    const validPrice = cartPrice.safeParse(item.price).success && new Decimal(item.price).gt(0);
    if (!validPrice) error.price = "priceValidation";
    else if (draft.enabled && option && new Decimal(item.price).gte(option.price))
      error.price = "belowRegular";
    if (
      item.capacity === null ||
      !Number.isSafeInteger(item.capacity) ||
      item.capacity < Math.max(1, item.reserved) ||
      item.capacity > 1000000
    )
      error.capacity = "quotaValidation";
    if (
      item.perUserLimit !== null &&
      (!Number.isSafeInteger(item.perUserLimit) || item.perUserLimit < 1 || item.perUserLimit > 100)
    )
      error.limit = "limitValidation";
    if (draft.enabled && (!option || eligibilityForEvent(option, draft.startsAt) !== "eligible"))
      error.eligible = "cannotEnable";
    if (Object.keys(error).length) rows.set(item.skuId, error);
  }
  return { name, dates, items, rows, invalid: name || dates || items || rows.size > 0 };
}
export function eventTotals(
  session: AdminFlashSession,
  options: ReadonlyMap<number, FlashCatalogSku>,
) {
  return session.items.reduce(
    (total, item) => {
      const quota = Math.max(0, item.capacity - item.reserved),
        option = options.get(item.skuId);
      return {
        capacity: total.capacity + item.capacity,
        reserved: total.reserved + item.reserved,
        remaining: total.remaining + quota,
        available:
          total.available +
          (option && eligibilityForEvent(option, session.startsAt) === "eligible"
            ? Math.min(quota, Math.max(0, option.stocks))
            : 0),
      };
    },
    { capacity: 0, reserved: 0, remaining: 0, available: 0 },
  );
}
