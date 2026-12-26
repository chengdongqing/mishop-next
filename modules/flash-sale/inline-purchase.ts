import type { FlashOffer } from "./read";

export function flashBuyHref(productId: number, skuId: number) {
  return "/products/" + productId + "/buy?" + new URLSearchParams({ sku: String(skuId) });
}
function positiveQuery(value: string | null) {
  if (!value || !/^[1-9]\d*$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}
type Query = Pick<URLSearchParams, "getAll">;
export function parseFlashBuyQuery(query: Query) {
  const sku = query.getAll("sku");
  // Legacy activity query parameters never influence current offer choice.
  return { skuId: sku.length === 1 ? positiveQuery(sku[0]) : undefined };
}
export function selectProductFlashOffer(
  offers: readonly FlashOffer[],
  productId: number,
  skuId: number,
  receivedAt?: number,
  now = Date.now(),
) {
  const elapsed = receivedAt ? Math.max(0, now - receivedAt) : 0;
  return offers.find(
    (offer) =>
      offer.productId === productId &&
      offer.skuId === skuId &&
      offer.serverNow + elapsed < offer.endsAt,
  );
}
export type FlashAvailability =
  | "unavailable"
  | "revision"
  | "upcoming"
  | "ended"
  | "soldOut"
  | "active";
export function flashAvailability(
  offer: FlashOffer | undefined,
  receivedAt: number,
  revision: number,
  now = Date.now(),
): FlashAvailability {
  if (!offer || !receivedAt) return "unavailable";
  if (offer.attributeRevision !== revision) return "revision";
  const serverNow = offer.serverNow + Math.max(0, now - receivedAt);
  if (serverNow < offer.startsAt) return "upcoming";
  if (serverNow >= offer.endsAt) return "ended";
  if (offer.remaining <= 0) return "soldOut";
  return "active";
}
