import type { Result } from "@/lib/result";
import type { CartProduct, CartDisplayQuote } from "@/types/product";
import { cartSummary, reduceCart, sameCartLine, type CartChange } from "./state";
import { loadCart, updateGuest, acceptGuestCartPrice, type CartStorage } from "./storage";
import { CartError, cartInput, cartIdentityPending } from "./rules";

interface CartApi {
  findCartItems(): Promise<CartProduct[]>;
  syncCart(products: CartProduct[]): Promise<void | { retainedLineKeys: string[] }>;
  refreshGuestNativeCartQuotes?: (
    products: { lineKey: string; productId: number; skuId: number }[],
  ) => Promise<
    Array<
      Pick<
        CartProduct,
        "skuId" | "lineKey" | "customizationIssue" | "stocks" | "limits" | "enabled" | "skuDeleted"
      >
    >
  >;
  refreshGuestCartQuotes?(
    products: CartProduct[],
  ): Promise<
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
  addToCart(
    product: Pick<
      CartProduct,
      "skuId" | "productId" | "quantity" | "attributeRevision" | "flashItemId" | "flashUnitPrice"
    >,
  ): Promise<Result<unknown>>;
  modifyCartItem(patch: {
    id: number;
    quantity?: number;
    checked?: boolean;
  }): Promise<Result<CartDisplayQuote | undefined>>;
  acceptCartPrice?(input: {
    id: number;
    previousItemId: number;
    previousPrice: string;
    nextItemId: number | null;
    nextPrice: string;
  }): Promise<Result<unknown>>;
  modifyAllChecked(checked: boolean): Promise<void>;
  removeFromCart(id: number): Promise<void>;
  removeSelected(): Promise<void>;
}

async function persist(
  api: CartApi,
  products: CartProduct[],
  change: Exclude<CartChange, { type: "add" }>,
) {
  switch (change.type) {
    case "checkAll":
      await api.modifyAllChecked(change.checked);
      break;
    case "removeSelected":
      await api.removeSelected();
      break;
    default: {
      const id = products.find((item) => sameCartLine(item, change))?.id;
      if (!id) throw new CartError("购物车商品已变化，请刷新后重试");
      if (change.type === "remove") await api.removeFromCart(id);
      else {
        const patch =
          change.type === "check" ? { checked: change.checked } : { quantity: change.quantity };
        const result = await api.modifyCartItem({ id, ...patch });
        if (!result.ok) throw new CartError(result.error);
        const quote = result.data;
        if (change.type === "quantity" && quote) {
          return reduceCart(
            products.map((p) => (p.id === id ? { ...p, ...quote, flashIssue: undefined } : p)),
            change,
          );
        }
      }
    }
  }
  return reduceCart(products, change);
}

export function createCartStore(
  loggedIn: boolean,
  api: CartApi,
  storage: () => CartStorage,
  warn: (message: string) => void,
) {
  let confirmed: CartProduct[] = [];
  const pending: CartChange[] = [];
  const listeners = new Set<() => void>();
  const initial = { ...cartSummary([]), isLoading: true, isSaving: false };
  let snapshot = initial;
  let loading = true;
  let started = false;
  let repricing = false;
  const stamp = (rows: CartProduct[]) =>
    rows.map((row) =>
      row.flashTiming
        ? { ...row, flashTiming: { ...row.flashTiming, receivedAt: Date.now() } }
        : row,
    );
  let lastReadAt = 0;
  let tail = Promise.resolve();
  // 写入确认和列表读取是两个请求。只重试未完成的读取，避免重复加购。
  let addedSku: number | undefined;
  const active = () => listeners.size > 0;
  function assertActive() {
    if (!active()) throw new CartError(cartIdentityPending);
  }
  function publish() {
    // 加购需要服务端生成行 ID，其余行级操作在已确认快照上按提交顺序重放。
    const visible = pending.reduce(
      (rows, change) => (change.type === "add" ? rows : reduceCart(rows, change)),
      confirmed,
    );
    snapshot = {
      ...cartSummary(visible),
      isLoading: loading,
      isSaving: repricing || pending.length > 0,
    };
    listeners.forEach((listener) => listener());
  }
  function enqueue(work: () => Promise<void>) {
    const task = tail.then(work);
    tail = task.catch(() => {});
    return task;
  }
  function reloadCart(initialLoad = false, quiet = false) {
    return enqueue(async () => {
      if (!active()) {
        if (initialLoad) started = false;
        return;
      }
      if (!quiet) {
        loading = true;
        publish();
      }
      let aborted = false;
      try {
        const next =
          loggedIn && !initialLoad
            ? await api.findCartItems()
            : await loadCart(
                loggedIn,
                storage,
                api,
                (message) => {
                  if (active()) warn(message);
                },
                () => {
                  if (!active()) aborted = true;
                  return !aborted;
                },
              );
        // An identity check can temporarily detach the store while this read
        // is in flight. Do not overwrite its confirmed snapshot with an aborted
        // initial load; if that same identity resumes, initialize only as needed.
        if (!active() || aborted) {
          if (initialLoad) {
            started = false;
            if (active()) {
              started = true;
              void reloadCart(true);
            }
          }
          return;
        }
        confirmed = stamp(next);
        lastReadAt = Date.now();
        addedSku = undefined;
      } catch {
        if (active()) warn("购物车加载失败，请刷新重试");
        else if (initialLoad) started = false;
      } finally {
        loading = false;
        publish();
      }
    });
  }
  async function saveAccount(change: CartChange) {
    if (addedSku !== undefined) {
      const retry = change.type === "add" && change.product.skuId === addedSku;
      await refreshAfterAdd();
      if (retry) return;
      assertActive();
    }
    if (change.type !== "add") {
      const previous = confirmed;
      confirmed = await persist(api, confirmed, change);
      if (
        change.type === "quantity" &&
        confirmed.some(
          (p) =>
            sameCartLine(p, change) &&
            p.flashItemId &&
            !previous.find((old) => sameCartLine(old, p))?.flashTiming,
        )
      ) {
        if (active()) confirmed = stamp(await api.findCartItems());
        else lastReadAt = 0;
      }
      return;
    }
    const { skuId, productId, attributeRevision, flashItemId, flashUnitPrice } = change.product;
    const result = await api.addToCart({
      skuId,
      productId,
      quantity: 1,
      ...(flashItemId ? { flashItemId, flashUnitPrice } : {}),
      ...(attributeRevision === undefined ? {} : { attributeRevision }),
    });
    if (!result.ok) throw new CartError(result.error);
    addedSku = skuId;
    if (active()) await refreshAfterAdd();
  }

  async function refreshAfterAdd() {
    try {
      const rows = await api.findCartItems();
      if (!active()) return;
      confirmed = stamp(rows);
      lastReadAt = Date.now();
      addedSku = undefined;
    } catch {
      throw new CartError("商品已加入购物车，列表刷新失败，请刷新页面查看，勿重复添加");
    }
  }

  function changeCart(change: CartChange, guestDesign = false) {
    if (!active()) return Promise.reject(new CartError(cartIdentityPending));
    if (
      change.type === "add" &&
      (change.product.lineKey ||
        change.product.customization ||
        change.product.guestCustomization) &&
      !(
        guestDesign &&
        !loggedIn &&
        change.product.guestCustomization &&
        change.product.lineKey &&
        change.product.customization
      )
    )
      return Promise.reject(new CartError("个性化商品请通过设计页面加入购物车"));
    if (change.type === "quantity" && !cartInput.shape.quantity.safeParse(change.quantity).success)
      return Promise.reject(new CartError("商品数量无效"));
    pending.push(change);
    publish();
    return enqueue(async () => {
      try {
        assertActive();
        if (loggedIn) await saveAccount(change);
        else {
          try {
            const previous = confirmed;
            confirmed = updateGuest(storage(), change).map((p) => {
              const old = previous.find(
                (row) =>
                  sameCartLine(row, p) &&
                  row.flashItemId === p.flashItemId &&
                  row.flashUnitPrice === p.flashUnitPrice,
              );
              return old?.flashTiming ? { ...p, flashTiming: old.flashTiming } : p;
            });
            if (change.type === "add" && change.product.flashTiming)
              confirmed = confirmed.map((p) =>
                sameCartLine(p, change.product)
                  ? { ...p, flashTiming: change.product.flashTiming }
                  : p,
              );
          } catch (error) {
            if (error instanceof CartError) throw error;
            throw new CartError("购物车保存失败，请检查浏览器存储");
          }
        }
      } finally {
        pending.shift();
        publish();
      }
    });
  }
  function acceptPrice(product: CartProduct) {
    if (!active()) return Promise.reject(new CartError(cartIdentityPending));
    const { flashItemId, flashUnitPrice, flashReprice } = product;
    if (repricing || !flashItemId || !flashUnitPrice || !flashReprice)
      return Promise.reject(new CartError("闪购价格已变化，请重新确认"));
    repricing = true;
    publish();
    return enqueue(async () => {
      try {
        assertActive();
        if (loggedIn) {
          if (!product.id || !api.acceptCartPrice)
            throw new CartError("购物车商品已变化，请刷新后重试");
          const result = await api.acceptCartPrice({
            id: product.id,
            previousItemId: flashItemId,
            previousPrice: flashUnitPrice,
            nextItemId: flashReprice.flashItemId,
            nextPrice: flashReprice.price,
          });
          if (!result.ok) throw new CartError(result.error);
          if (!active()) {
            lastReadAt = 0;
            return;
          }
          confirmed = stamp(await api.findCartItems());
        } else {
          if (!api.refreshGuestCartQuotes) throw new CartError("购物车商品已变化，请刷新后重试");
          const previous = confirmed;
          confirmed = stamp(
            await acceptGuestCartPrice(storage(), product, api.refreshGuestCartQuotes, active),
          ).map((row) => {
            if (row.skuId === product.skuId) return row;
            const old = previous.find(
              (p) =>
                sameCartLine(p, row) &&
                p.flashItemId === row.flashItemId &&
                p.flashUnitPrice === row.flashUnitPrice,
            );
            return old?.flashTiming ? { ...row, flashTiming: old.flashTiming } : row;
          });
        }
        lastReadAt = Date.now();
      } finally {
        repricing = false;
        publish();
      }
    });
  }
  const actions = {
    reloadCart: () => reloadCart(),
    refreshQuotes: () => reloadCart(false, true),
    acceptPrice,
    addToCart: (product: CartProduct) => changeCart({ type: "add", product }),
    addGuestCustomization: (product: CartProduct) => {
      if (loggedIn || !product.guestCustomization || !product.lineKey || !product.customization)
        return Promise.reject(new CartError(cartIdentityPending));
      return changeCart({ type: "add", product }, true);
    },
    removeFromCart: ({ skuId, lineKey }: CartProduct) =>
      changeCart({ type: "remove", skuId, lineKey }),
    modifyCount: ({ skuId, lineKey }: CartProduct, quantity: number) =>
      changeCart({ type: "quantity", skuId, lineKey, quantity }),
    setChecked: ({ skuId, lineKey }: CartProduct, checked: boolean) =>
      changeCart({ type: "check", skuId, lineKey, checked }),
    setAllChecked: (checked: boolean) => changeCart({ type: "checkAll", checked }),
    removeSelected: () => changeCart({ type: "removeSelected" }),
  };
  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    actions,
    subscribe(listener: () => void) {
      const resumed = !active();
      listeners.add(listener);
      if (!started) {
        started = true;
        void reloadCart(true);
      } else if (
        resumed &&
        !loading &&
        (!loggedIn || addedSku !== undefined || Date.now() - lastReadAt > 30_000)
      ) {
        // Focus need not reinitialize/sync the cart. Refresh an old snapshot (or
        // read cheap guest storage) so cross-tab changes are not lost indefinitely.
        void reloadCart();
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
