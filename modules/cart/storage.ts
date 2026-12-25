import { z } from "zod";
import { cartInput, positiveId, cartPrice } from "./rules";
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
  },
  warn: (message: string) => void,
  active: () => boolean,
) {
  let guest: CartProduct[] = [];
  try {
    const cache = storage();
    const { raw, products } = readGuest(cache);
    guest = products;
    if (loggedIn && products.length) {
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
