import { z } from "zod";
import { cartInput, positiveId, cartPrice, CartError, cartIdentityPending } from "./rules";
import Decimal from "decimal.js";
import { applyGuestChange, type CartChange } from "./state";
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
});

function parseGuest(raw: string | null) {
  if (!raw) return { raw, products: [] as CartProduct[] };
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error("购物车缓存格式错误");
  const bySku = new Map<number, CartProduct>();
  for (const item of data) {
    if (item && typeof item === "object" && (item.lineKey || item.customization))
      throw new Error("访客缓存不能包含个性化商品");
    const parsed = cachedProduct.safeParse(item);
    if (!parsed.success) throw new Error("购物车缓存包含无效商品");
    bySku.set(parsed.data.skuId, parsed.data);
  }
  return { raw, products: Array.from(bySku.values()) };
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
  cache.setItem(cartKey, JSON.stringify(next));
  return next;
}

export async function loadCart(
  loggedIn: boolean,
  storage: () => CartStorage,
  api: {
    syncCart: (products: CartProduct[]) => Promise<void>;
    findCartItems: () => Promise<CartProduct[]>;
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
    if (!loggedIn && products.length && products.length <= 100 && api.refreshGuestCartQuotes) {
      const quotes = await api.refreshGuestCartQuotes(products);
      const bySku = new Map(quotes.map((q) => [q.skuId, q]));
      guest = products.map((p) => ({ ...p, ...bySku.get(p.skuId) }));
      // Remember a displayed quote before sign-in. Never overwrite concurrent tab edits.
      if (active() && cache.getItem(cartKey) === raw) {
        const next = JSON.stringify(guest.map(({ flashTiming: _transient, ...row }) => row));
        if (next !== raw) cache.setItem(cartKey, next);
      }
    }
    if (loggedIn && products.length && active()) {
      await api.syncCart(products);
      // 同步过程中其他标签页可能已修改访客购物车。
      if (cache.getItem(cartKey) === raw) cache.removeItem(cartKey);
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
  const current = products.find((p) => p.skuId === product.skuId);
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
  const next = products.map((p) => (p.skuId === product.skuId ? { ...candidate, ...verified } : p));
  cache.setItem(cartKey, JSON.stringify(next.map(({ flashTiming: _transient, ...row }) => row)));
  return next;
}
