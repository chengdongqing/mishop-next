import { z } from "zod";
import { cartInput, positiveId, cartPrice, CartError, cartIdentityPending } from "./rules";
import Decimal from "decimal.js";
import { applyGuestChange, cartLineIdentity, type CartChange } from "./state";
import { customizationSnapshot } from "./customization";
import type { CartProduct } from "@/types/product";

export const cartKey = "cart-products";
export type CartStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const cachedProduct = cartInput.extend({
  productId: positiveId,
  productSlug: z.string().nullish(),
  productName: z.string(),
  fullName: z.string(),
  skuName: z.string(),
  pictureUrl: z.string().min(1),
  price: cartPrice,
  ordinaryPrice: cartPrice.optional(),
  flashIssue: z.string().optional(),
  flashReprice: z.object({ flashItemId: positiveId.nullable(), price: cartPrice }).optional(),
  checked: z.boolean(),
  stocks: z.number().int().nonnegative().optional(),
  limits: z.number().int().nullish(),
  enabled: z.boolean().optional(),
  attributeIssue: z.string().optional(),
  skuDeleted: z.literal(true).optional(),
  customizationIssue: z.string().optional(),
  lineKey: z
    .string()
    .regex(/^(?:|[a-f0-9]{64})$/)
    .optional(),
  guestCustomization: z.literal(true).optional(),
  customization: customizationSnapshot.nullish(),
  customizationPhotoIds: z
    .array(z.string().regex(/^[a-f0-9]{32}$/))
    .max(10)
    .optional(),
  customizationEffectPreviewUrl: z
    .string()
    .regex(/^\/api\/customization\/guest-effect-previews\/[a-f0-9]{64}$/)
    .optional(),
  customizationFee: cartPrice.optional(),
  baseUnitPrice: cartPrice.optional(),
  printTestOnly: z.literal(true).optional(),
  printTestReason: z.string().optional(),
});

function parseGuest(raw: string | null) {
  if (!raw) return { raw, products: [] as CartProduct[] };
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error("购物车缓存格式错误");
  const byLine = new Map<string, CartProduct>();
  for (const item of data) {
    const parsed = cachedProduct.safeParse(item);
    if (!parsed.success) throw new Error("购物车缓存包含无效商品");
    const row = parsed.data;
    if (row.lineKey || row.customization || row.guestCustomization) {
      // The cache contains a buyer-visible display projection, never a trusted
      // native production snapshot. The merge endpoint resolves the private draft.
      if (
        !row.guestCustomization ||
        !row.lineKey ||
        !row.customization ||
        row.customization.production ||
        Object.keys(row.customization.selections).length ||
        row.customizationEffectPreviewUrl !==
          "/api/customization/guest-effect-previews/" + row.lineKey ||
        row.flashItemId ||
        row.flashUnitPrice
      )
        throw new Error("访客缓存包含无效个性化商品");
    }
    byLine.set(cartLineIdentity(row), row);
  }
  // Persist the array oldest-first for consistent storage across clients and tabs,
  // while presenting newest-first.
  return { raw, products: Array.from(byLine.values()).reverse() };
}

export function readGuest(cache: CartStorage) {
  return parseGuest(cache.getItem(cartKey));
}

// 写入前重新读取，避免用上一次渲染时的旧快照覆盖其他标签页的新商品。
export function updateGuest(cache: CartStorage, change: CartChange) {
  const raw = cache.getItem(cartKey);
  let rows: CartProduct[];
  try {
    rows = parseGuest(raw).products;
  } catch (error) {
    // 仅在下一次主动加购时恢复损坏的缓存，先备份原始值，备份失败则不覆盖。
    if (!raw || change.type !== "add") throw error;
    cache.setItem(cartKey + "-invalid", raw);
    rows = [];
  }
  const next = applyGuestChange(rows, change);
  cache.setItem(cartKey, JSON.stringify([...next].reverse()));
  return next;
}

export async function loadCart(
  loggedIn: boolean,
  storage: () => CartStorage,
  api: {
    syncCart: (products: CartProduct[]) => Promise<void | { retainedLineKeys: string[] }>;
    findCartItems: () => Promise<CartProduct[]>;
    refreshGuestNativeCartQuotes?: (
      products: { lineKey: string; productId: number; skuId: number }[],
    ) => Promise<
      Array<
        Pick<
          CartProduct,
          | "skuId"
          | "lineKey"
          | "customizationIssue"
          | "stocks"
          | "limits"
          | "enabled"
          | "skuDeleted"
        >
      >
    >;
    refreshGuestCartQuotes?: (
      products: CartProduct[],
    ) => Promise<
      Pick<
        CartProduct,
        | "skuId"
        | "flashItemId"
        | "flashUnitPrice"
        | "ordinaryPrice"
        | "price"
        | "flashIssue"
        | "flashTiming"
        | "flashReprice"
        | "skuDeleted"
        | "attributeIssue"
        | "enabled"
      >[]
    >;
  },
  warn: (message: string) => void,
  active: () => boolean,
) {
  let guest: CartProduct[] = [];
  try {
    const cache = storage();
    const { raw, products } = readGuest(cache);
    guest = products;
    let refreshed = false;
    const ordinary = products.filter((p) => !p.guestCustomization);
    if (!loggedIn && ordinary.length && ordinary.length <= 100 && api.refreshGuestCartQuotes) {
      const quotes = await api.refreshGuestCartQuotes(ordinary);
      refreshed = true;
      const bySku = new Map(quotes.map((q) => [q.skuId, q]));
      guest = products.map((p) =>
        p.guestCustomization
          ? p
          : {
              ...p,
              ...bySku.get(p.skuId),
              ...(bySku.get(p.skuId)?.skuDeleted ? { checked: false } : {}),
            },
      );
    }
    const custom = products.filter((p) => p.guestCustomization && p.lineKey);
    if (!loggedIn && custom.length && custom.length <= 30 && api.refreshGuestNativeCartQuotes) {
      const updates = await api.refreshGuestNativeCartQuotes(
        custom.map((p) => ({
          lineKey: p.lineKey!,
          skuId: p.skuId,
          productId: p.productId,
        })),
      );
      refreshed = true;
      const byLine = new Map(updates.map((q) => [cartLineIdentity(q), q]));
      guest = guest.map((p) => ({
        ...p,
        ...byLine.get(cartLineIdentity(p)),
        ...(byLine.get(cartLineIdentity(p))?.skuDeleted ? { checked: false } : {}),
      }));
    }
    // Remember a displayed quote before sign-in. Never overwrite concurrent tab edits.
    if (!loggedIn && refreshed && active() && cache.getItem(cartKey) === raw) {
      const next = JSON.stringify(
        [...guest].reverse().map(({ flashTiming: _transient, ...row }) => row),
      );
      if (next !== raw && raw !== null) cache.setItem(cartKey, next);
    }
    if (loggedIn && products.length && active()) {
      const outcome = await api.syncCart([...products].reverse());
      // Retain unmergeable archived personalized drafts locally; valid rows
      // were transferred and must not repeatedly overwrite the account cart.
      if (cache.getItem(cartKey) === raw) {
        if (outcome?.retainedLineKeys.length) {
          const retained = new Set(outcome.retainedLineKeys);
          cache.setItem(
            cartKey,
            JSON.stringify(
              [...products]
                .reverse()
                .filter((p) => retained.has(cartLineIdentity(p)))
                .map((p) => ({
                  ...p,
                  checked: false,
                  skuDeleted: true,
                  attributeIssue: "规格已失效，请移除",
                })),
            ),
          );
          warn("部分失效的个性化商品保留在访客购物车，请移除后再同步");
        } else cache.removeItem(cartKey);
      }
    }
  } catch {
    warn(
      loggedIn
        ? "本地购物车未能完整同步，已保留缓存，请稍后重试"
        : "无法读取本地购物车，请检查浏览器存储",
    );
  }
  if (!loggedIn) return guest;
  if (!active()) return [];
  return api.findCartItems();
}

/** Guest acceptance is local-only, confirmed with a fresh public server quote.
 * Compare old cached identity and quantity to avoid replacing concurrent-tab edits. */
export async function acceptGuestCartPrice(
  cache: CartStorage,
  product: CartProduct,
  quote: NonNullable<Parameters<typeof loadCart>[2]["refreshGuestCartQuotes"]>,
  active: () => boolean,
) {
  const { raw, products } = readGuest(cache);
  const current = products.find((p) => p.skuId === product.skuId && !p.guestCustomization);
  if (
    !current ||
    current.quantity !== product.quantity ||
    current.flashItemId !== product.flashItemId ||
    !current.flashUnitPrice ||
    !product.flashUnitPrice ||
    !new Decimal(current.flashUnitPrice).eq(product.flashUnitPrice) ||
    !product.flashReprice
  )
    throw new CartError("闪购价格已变化，请重新确认");
  const [fresh] = await quote([current]);
  if (!active()) throw new CartError(cartIdentityPending);
  if (
    fresh?.skuDeleted ||
    !fresh?.flashReprice ||
    fresh.flashReprice.flashItemId !== product.flashReprice.flashItemId ||
    !new Decimal(fresh.flashReprice.price).eq(product.flashReprice.price) ||
    cache.getItem(cartKey) !== raw
  )
    throw new CartError("闪购价格已变化，请重新确认");
  const newId = fresh.flashReprice.flashItemId;
  const candidate = {
    ...current,
    ...fresh,
    flashItemId: newId,
    flashUnitPrice: newId ? fresh.flashReprice.price : null,
    flashIssue: undefined,
    flashReprice: undefined,
  };
  // Re-read with new binding, ensuring new promotion remains available and its quantity passes.
  const [verified] = await quote([candidate]);
  if (!active()) throw new CartError(cartIdentityPending);
  if (
    !verified ||
    verified.flashIssue ||
    (verified.flashItemId ?? null) !== newId ||
    !new Decimal(verified.price).eq(fresh.flashReprice.price) ||
    cache.getItem(cartKey) !== raw
  )
    throw new CartError("闪购价格已变化，请重新确认");
  const next = products.map((p) =>
    p.skuId === product.skuId && !p.guestCustomization ? { ...candidate, ...verified } : p,
  );
  cache.setItem(
    cartKey,
    JSON.stringify([...next].reverse().map(({ flashTiming: _transient, ...row }) => row)),
  );
  return next;
}
