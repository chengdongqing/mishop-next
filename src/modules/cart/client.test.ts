import { expect, it, vi } from "vite-plus/test";
import type { CartProduct, CartDisplayQuote } from "@/types/product";
import { Result } from "@/lib/result";
import { createCartStore } from "./client";
import { cartKey, readGuest, loadCart } from "./storage";
import { cartSummary, reduceCart } from "./state";

const line: CartProduct = Object.freeze({
  id: 10,
  skuId: 3,
  productId: 2,
  productName: "手机",
  skuName: "黑",
  fullName: "手机 黑",
  quantity: 1,
  checked: true,
  price: "10.10",
  pictureUrl: "/a.png",
  limits: 3,
});
const other = { ...line, id: 11, skuId: 4, checked: false, price: "0.20" };
function fixture(loggedIn: boolean, raw: string | null = null) {
  const data = new Map<string, string>();
  if (raw !== null) data.set(cartKey, raw);
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
  const api = {
    findCartItems: vi.fn(async () => [line, other]),
    syncCart: vi.fn(async (_products: CartProduct[]) => {}),
    modifyCartItem: vi.fn(async (_patch: { id: number; checked?: boolean; quantity?: number }) =>
      Result.ok<CartDisplayQuote | undefined>(),
    ),
    modifyAllChecked: vi.fn(async () => {}),
    removeSelected: vi.fn(async () => {}),
    removeFromCart: vi.fn(async () => {}),
    addToCart: vi.fn(async () => Result.ok()),
  };
  const warn = vi.fn();
  const store = createCartStore(loggedIn, api, () => storage, warn);
  const ready = Promise.withResolvers<void>();
  const unsubscribe = store.subscribe(() => {
    if (!store.getSnapshot().isLoading) ready.resolve();
  });
  return { data, storage, api, warn, store, unsubscribe, ready: ready.promise, ...store.actions };
}

it("行更新保留历史快照和未变行，全部与已选金额共用结算精度", () => {
  const rows = [line, other];
  const changed = reduceCart(rows, { type: "quantity", skuId: 3, quantity: 3 });
  expect(rows[0].quantity).toBe(1);
  expect(changed[1]).toBe(other);
  expect(cartSummary(changed)).toMatchObject({
    totalCount: 4,
    totalAmount: "30.5",
    selectedCount: 3,
    selectedAmount: "30.3",
  });
});

it("访客连续加购按 SKU 合并，超限或存储失败都保留原快照", async () => {
  const f = fixture(false);
  await f.ready;
  await Promise.all([f.addToCart(line), f.addToCart(line), f.addToCart(line)]);
  await expect(f.addToCart(line)).rejects.toThrow("限购");
  expect(f.store.getSnapshot().products).toHaveLength(1);
  expect(readGuest(f.storage).products[0].quantity).toBe(3);
  expect(f.api.addToCart).not.toHaveBeenCalled();
  f.storage.setItem = () => {
    throw new Error("quota");
  };
  await expect(f.removeFromCart(line)).rejects.toThrow("保存失败");
  expect(f.store.getSnapshot().selectedCount).toBe(3);
});
it("访客写入保留其他标签页添加的行，删除已选不误删未选", async () => {
  const f = fixture(false, JSON.stringify([line]));
  await f.ready;
  f.data.set(cartKey, JSON.stringify([line, other]));
  await f.modifyCount(line, 2);
  expect(f.store.getSnapshot().totalCount).toBe(3);
  await f.removeSelected();
  expect(readGuest(f.storage).products.map((p) => p.skuId)).toEqual([4]);
});
it("登录只同步一次，清理缓存前比对原始快照", async () => {
  const f = fixture(true, JSON.stringify([line]));
  f.api.syncCart.mockImplementationOnce(async () => {
    f.data.set(cartKey, JSON.stringify([other]));
  });
  await f.ready;
  await f.reloadCart();
  expect(f.api.syncCart).toHaveBeenCalledTimes(1);
  expect(readGuest(f.storage).products[0].skuId).toBe(4);
  expect(f.store.getSnapshot().products).toEqual([line, other]);
});
it("登录同步成功只移除购物车缓存，旧访客记录不携带服务端行 ID", async () => {
  const f = fixture(true, JSON.stringify([line]));
  f.data.set("theme", "dark");
  await f.ready;
  expect(f.api.syncCart.mock.calls[0][0][0]).not.toHaveProperty("id");
  expect(f.data.has(cartKey)).toBe(false);
  expect(f.data.get("theme")).toBe("dark");
});
it.each(["{", JSON.stringify([{ ...line, price: "NaN" }]), JSON.stringify([line])])(
  "异常缓存或同步失败保留原文且继续读取账号购物车 %s",
  async (raw) => {
    const f = fixture(true, raw);
    f.api.syncCart.mockRejectedValueOnce(new Error("库存不足"));
    await f.ready;
    expect(f.warn).toHaveBeenCalledOnce();
    expect(f.data.get(cartKey)).toBe(raw);
    expect(f.store.getSnapshot().products).toEqual([line, other]);
  },
);
it("先发操作失败只回滚自身，保留排队中的数量和勾选状态", async () => {
  const f = fixture(true);
  await f.ready;
  const first = Promise.withResolvers<Result<CartDisplayQuote | undefined>>();
  const sent = Promise.withResolvers<void>();
  f.api.modifyCartItem.mockImplementationOnce(() => {
    sent.resolve();
    return first.promise;
  });
  const a = f.modifyCount(line, 2);
  const b = f.modifyCount(line, 3);
  const c = f.setChecked(other, true);
  await sent.promise;
  expect(f.api.modifyCartItem).toHaveBeenCalledTimes(1);
  expect(f.store.getSnapshot()).toMatchObject({
    isSaving: true,
    totalCount: 4,
    selectedAmount: "30.5",
  });
  first.resolve(Result.fail("库存不足"));
  await expect(a).rejects.toThrow("库存不足");
  await Promise.all([b, c]);
  expect(f.api.modifyCartItem.mock.calls.map((args) => args[0])).toEqual([
    { id: 10, quantity: 2 },
    { id: 10, quantity: 3 },
    { id: 11, checked: true },
  ]);
  expect(f.store.getSnapshot()).toMatchObject({ isSaving: false, selectedAmount: "30.5" });
});
it("全选、单行删除与批量删除失败恢复同一份汇总", async () => {
  const f = fixture(true);
  await f.ready;
  f.api.modifyAllChecked.mockRejectedValueOnce(new Error("断线"));
  const request = f.setAllChecked(true);
  expect(f.store.getSnapshot().selectedCount).toBe(2);
  await expect(request).rejects.toThrow("断线");
  f.api.removeFromCart.mockRejectedValueOnce(new Error("断线"));
  f.api.removeSelected.mockRejectedValueOnce(new Error("断线"));
  await expect(f.removeFromCart(line)).rejects.toThrow();
  await expect(f.removeSelected()).rejects.toThrow();
  expect(f.store.getSnapshot()).toMatchObject({ selectedCount: 1, totalCount: 2, isSaving: false });
});
it("退出后不发送旧会话队列中尚未开始的写入", async () => {
  const f = fixture(true);
  await f.ready;
  const request = f.setAllChecked(true);
  f.unsubscribe();
  await expect(request).rejects.toThrow("购物车身份尚未确认");
  expect(f.api.modifyAllChecked).not.toHaveBeenCalled();
});

it("损坏的访客缓存先保留原文，下一次加购可恢复使用", async () => {
  const f = fixture(false, "{");
  await f.ready;
  expect(f.data.get(cartKey)).toBe("{");
  expect(f.store.getSnapshot().totalCount).toBe(0);
  await f.addToCart(line);
  expect(f.data.get(cartKey + "-invalid")).toBe("{");
  expect(readGuest(f.storage).products[0].skuId).toBe(line.skuId);
});

it("加购已确认而列表读取失败时明确提示，刷新不会重复写入", async () => {
  const f = fixture(true);
  await f.ready;
  f.api.findCartItems.mockRejectedValueOnce(new Error("断线"));
  await expect(f.addToCart(line)).rejects.toThrow("已加入购物车");
  expect(f.store.getSnapshot().isSaving).toBe(false);
  await f.reloadCart();
  expect(f.api.addToCart).toHaveBeenCalledTimes(1);
  expect(f.api.addToCart).toHaveBeenCalledWith({ productId: 2, skuId: 3, quantity: 1 });
});

it("重复订阅不重复同步，刷新期间不使用旧缓存覆盖账号已保存的数量", async () => {
  const f = fixture(true, JSON.stringify([line]));
  f.unsubscribe();
  const loaded = Promise.withResolvers<void>();
  const stop = f.store.subscribe(() => {
    if (!f.store.getSnapshot().isLoading) loaded.resolve();
  });
  await loaded.promise;
  f.data.set(cartKey, JSON.stringify([other]));
  await f.reloadCart();
  expect(f.api.syncCart).toHaveBeenCalledTimes(1);
  expect(f.store.getSnapshot().products[0].skuId).toBe(line.skuId);
  expect(readGuest(f.storage).products[0].skuId).toBe(other.skuId);
  stop();
});

it("加购已写入后，同规格重试只补读列表，后续正常加购仍有效", async () => {
  const f = fixture(true);
  await f.ready;
  f.api.findCartItems
    .mockRejectedValueOnce(new Error("断线"))
    .mockResolvedValueOnce([{ ...line, quantity: 2 }]);
  await expect(f.addToCart(line)).rejects.toThrow("已加入");
  await f.addToCart(line);
  expect(f.api.addToCart).toHaveBeenCalledTimes(1);
  expect(f.store.getSnapshot().totalCount).toBe(2);
  await f.addToCart(line);
  expect(f.api.addToCart).toHaveBeenCalledTimes(2);
});
it("账号切换时旧加购响应不触发新会话读取，访客缓存保持不变", async () => {
  const previous = fixture(true);
  await previous.ready;
  const sent = Promise.withResolvers<void>();
  const done = Promise.withResolvers<ReturnType<typeof Result.ok>>();
  previous.api.addToCart.mockImplementationOnce(() => {
    sent.resolve();
    return done.promise;
  });
  const pending = previous.addToCart(line);
  await sent.promise;
  previous.unsubscribe();
  const current = fixture(true);
  current.api.findCartItems.mockResolvedValueOnce([other]);
  await current.ready;
  done.resolve(Result.ok());
  await pending;
  expect(previous.api.findCartItems).toHaveBeenCalledTimes(1);
  expect(current.store.getSnapshot().products).toEqual([other]);
  expect(previous.data.size).toBe(0);
});
it("损坏缓存备份失败时不覆盖原始值", async () => {
  const f = fixture(false, "{");
  await f.ready;
  f.storage.setItem = () => {
    throw new Error("quota");
  };
  await expect(f.addToCart(line)).rejects.toThrow("保存失败");
  expect(f.data.get(cartKey)).toBe("{");
  expect(f.store.getSnapshot().totalCount).toBe(0);
});

it("an add abandoned before dispatch is not acknowledged as successful", async () => {
  const f = fixture(true);
  await f.ready;
  const pending = f.addToCart(line);
  f.unsubscribe();
  await expect(pending).rejects.toThrow("购物车身份尚未确认");
  expect(f.api.addToCart).not.toHaveBeenCalled();
  expect(f.store.getSnapshot().isSaving).toBe(false);
});

it("rejects invalid directly requested quantities rather than acknowledging a no-op", async () => {
  const f = fixture(true);
  await f.ready;
  for (const quantity of [0, -1, NaN, 1.5])
    await expect(f.modifyCount(line, quantity)).rejects.toThrow("商品数量无效");
  expect(f.api.modifyCartItem).not.toHaveBeenCalled();
});

it("a confirmed quantity update cannot trigger a new identity read after detachment", async () => {
  const f = fixture(true);
  await f.ready;
  const sent = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<Result<CartDisplayQuote | undefined>>();
  f.api.modifyCartItem.mockImplementationOnce(() => {
    sent.resolve();
    return reply.promise;
  });
  const pending = f.modifyCount(line, 2);
  await sent.promise;
  f.unsubscribe();
  reply.resolve(Result.ok({ price: "9.99", flashItemId: 77, flashUnitPrice: "9.99" }));
  await pending;
  expect(f.api.findCartItems).toHaveBeenCalledTimes(1);
});

it("a guest price confirmation does not update the cache after identity changes", async () => {
  const product = {
    ...line,
    price: "9.99",
    flashItemId: 77,
    flashUnitPrice: "9.99",
    flashReprice: { flashItemId: null, price: "10.10" },
  };
  const f = fixture(false, JSON.stringify([product]));
  await f.ready;
  const raw = f.data.get(cartKey);
  const sent = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<CartProduct[]>();
  const quote = vi.fn(() => {
    sent.resolve();
    return reply.promise;
  });
  Object.assign(f.api, { refreshGuestCartQuotes: quote });
  const pending = f.acceptPrice(product);
  await sent.promise;
  f.unsubscribe();
  reply.resolve([product]);
  await expect(pending).rejects.toThrow("购物车身份尚未确认");
  expect(quote).toHaveBeenCalledTimes(1);
  expect(f.data.get(cartKey)).toBe(raw);
});

function guestDesign(key: string, quantity = 2): CartProduct {
  const lineKey = key.repeat(64);
  return {
    ...line,
    id: undefined,
    quantity,
    guestCustomization: true,
    lineKey,
    customization: {
      version: 1,
      campaignId: 2,
      podProductId: 2,
      designRevision: "a".repeat(64),
      selections: {},
      display: [{ label: "名称", value: key }],
    },
    customizationEffectPreviewUrl: "/api/customization/guest-effect-previews/" + lineKey,
  };
}

it("游客定制按设计行保存所选数量，同规格不同设计独立并合计限购", async () => {
  const f = fixture(false);
  await f.ready;
  const a = guestDesign("a"),
    b = guestDesign("b", 1);
  await expect(f.addToCart(a)).rejects.toThrow("设计页面");
  await f.addGuestCustomization(a);
  await f.addGuestCustomization(b);
  expect(readGuest(f.storage).products.map((p) => [p.lineKey, p.quantity])).toEqual([
    [b.lineKey, 1],
    [a.lineKey, 2],
  ]);
  await expect(f.modifyCount(b, 2)).rejects.toThrow("限购");
  await f.setChecked(a, false);
  await f.removeSelected();
  expect(readGuest(f.storage).products.map((p) => [p.lineKey, p.quantity, p.checked])).toEqual([
    [a.lineKey, 2, false],
  ]);
  await f.reloadCart();
  expect(f.store.getSnapshot().products[0].customization?.display).toEqual(
    a.customization?.display,
  );
  expect(f.api.addToCart).not.toHaveBeenCalled();
});

it("登录合并保留游客定制的行身份，成功后清理本地缓存", async () => {
  const a = guestDesign("a");
  const f = fixture(true, JSON.stringify([a]));
  await f.ready;
  expect(f.api.syncCart).toHaveBeenCalledOnce();
  expect(f.api.syncCart.mock.calls[0][0][0]).toMatchObject({
    lineKey: a.lineKey,
    guestCustomization: true,
    quantity: 2,
  });
  expect(f.data.has(cartKey)).toBe(false);
  await expect(f.addGuestCustomization(a)).rejects.toThrow("身份");
});

it("本地访客设计缓存拒绝伪造生产快照、未标记定制行和外部效果图", async () => {
  const a = guestDesign("a");
  const f = fixture(false);
  await f.ready;
  for (const forged of [
    { ...a, guestCustomization: undefined },
    { ...a, customization: { ...a.customization, production: { kind: "fake" } } },
    { ...a, customizationEffectPreviewUrl: "https://untrusted.invalid/picture" },
  ]) {
    f.data.set(cartKey, JSON.stringify([forged]));
    expect(() => readGuest(f.storage)).toThrow();
  }
});

it("new guest entries appear first, previous cache ordering and quantity changes remain stable", async () => {
  const f = fixture(false, JSON.stringify([line, other]));
  await f.ready;
  expect(f.store.getSnapshot().products.map((p) => p.skuId)).toEqual([4, 3]);
  const fresh = { ...line, skuId: 5, id: undefined };
  await f.addToCart(fresh);
  await f.modifyCount(line, 2);
  await f.addToCart(other);
  expect(f.store.getSnapshot().products.map((p) => [p.skuId, p.quantity])).toEqual([
    [5, 1],
    [4, 2],
    [3, 2],
  ]);
  expect(readGuest(f.storage).products.map((p) => p.skuId)).toEqual([5, 4, 3]);
  expect(JSON.parse(f.data.get(cartKey)!).map((p: CartProduct) => p.skuId)).toEqual([3, 4, 5]);
  await f.reloadCart();
  expect(f.store.getSnapshot().products.map((p) => p.skuId)).toEqual([5, 4, 3]);
});
it("mixed guest merge transfers oldest-first ordering with the custom line intact", async () => {
  const a = guestDesign("a");
  const f = fixture(true, JSON.stringify([other, a, line]));
  await f.ready;
  expect(f.api.syncCart.mock.calls[0][0].map((p) => [p.skuId, p.lineKey])).toEqual([
    [other.skuId, undefined],
    [a.skuId, a.lineKey],
    [line.skuId, undefined],
  ]);
});

it("archived guest rows remain visible, unchecked and outside purchase totals", async () => {
  const f = fixture(false, JSON.stringify([line, other]));
  await f.ready;
  const products = await loadCart(
    false,
    () => f.storage,
    {
      findCartItems: async () => [],
      syncCart: async () => {},
      refreshGuestCartQuotes: async () => [
        {
          skuId: line.skuId,
          price: line.price,
          skuDeleted: true,
          attributeIssue: "规格已失效，请移除",
        },
      ],
    },
    f.warn,
    () => true,
  );
  expect(products.find((p) => p.skuId === line.skuId)).toMatchObject({
    skuDeleted: true,
    checked: false,
    pictureUrl: line.pictureUrl,
  });
  expect(cartSummary(products)).toMatchObject({ totalCount: 1, selectedCount: 0 });
  expect(readGuest(f.storage).products.find((p) => p.skuId === line.skuId)?.skuDeleted).toBe(true);
  await expect(f.reloadCart()).resolves.toBeUndefined();
  await expect(f.setChecked(line, true)).rejects.toThrow("规格已失效");
  await f.removeFromCart(line);
  expect(readGuest(f.storage).products).toHaveLength(1);
});

it("partial sign-in sync retains only the invalid personalized guest row locally", async () => {
  const customized = guestDesign("a");
  const f = fixture(false, JSON.stringify([line, customized]));
  await f.ready;
  const syncCart = vi.fn(async () => ({
    retainedLineKeys: [customized.skuId + ":" + customized.lineKey],
  }));
  const accountProducts = await loadCart(
    true,
    () => f.storage,
    { syncCart, findCartItems: async () => [line] },
    f.warn,
    () => true,
  );
  expect(accountProducts).toEqual([line]);
  expect(syncCart.mock.calls).toHaveLength(1);
  expect(readGuest(f.storage).products).toEqual([
    expect.objectContaining({ lineKey: customized.lineKey, skuDeleted: true, checked: false }),
  ]);
  expect(f.warn).toHaveBeenCalled();
});
