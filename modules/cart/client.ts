import type { Result } from "@/lib/result";
import type { CartProduct } from "@/types/product";
import { cartSummary, reduceCart, sameCartLine, type CartChange } from "./state";
import { loadCart, updateGuest, type CartStorage } from "./storage";
import { CartError, cartInput } from "./rules";

interface CartApi {
  findCartItems(): Promise<CartProduct[]>;
  syncCart(products: CartProduct[]): Promise<void>;
  addToCart(
    product: Pick<CartProduct, "skuId" | "productId" | "quantity" | "attributeRevision">,
  ): Promise<Result<unknown>>;
  modifyCartItem(patch: {
    id: number;
    quantity?: number;
    checked?: boolean;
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
  let tail = Promise.resolve();
  // 写入确认和列表读取是两个请求。只重试未完成的读取，避免重复加购。
  let addedSku: number | undefined;
  const active = () => listeners.size > 0;
  function publish() {
    // 加购需要服务端生成行 ID，其余行级操作在已确认快照上按提交顺序重放。
    const visible = pending.reduce(
      (rows, change) => (change.type === "add" ? rows : reduceCart(rows, change)),
      confirmed,
    );
    snapshot = { ...cartSummary(visible), isLoading: loading, isSaving: pending.length > 0 };
    listeners.forEach((listener) => listener());
  }
  function enqueue(work: () => Promise<void>) {
    const task = tail.then(work);
    tail = task.catch(() => {});
    return task;
  }
  function reloadCart(initialLoad = false) {
    return enqueue(async () => {
      if (!active()) {
        if (initialLoad) started = false;
        return;
      }
      loading = true;
      publish();
      try {
        confirmed =
          loggedIn && !initialLoad
            ? await api.findCartItems()
            : await loadCart(
                loggedIn,
                storage,
                api,
                (message) => {
                  if (active()) warn(message);
                },
                active,
              );
        addedSku = undefined;
      } catch {
        if (active()) warn("购物车加载失败，请刷新重试");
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
      if (!active() || retry) return;
    }
    if (change.type !== "add") {
      confirmed = await persist(api, confirmed, change);
      return;
    }
    const { skuId, productId, attributeRevision } = change.product;
    const result = await api.addToCart({
      skuId,
      productId,
      quantity: 1,
      ...(attributeRevision === undefined ? {} : { attributeRevision }),
    });
    if (!result.ok) throw new CartError(result.error);
    addedSku = skuId;
    if (active()) await refreshAfterAdd();
  }

  async function refreshAfterAdd() {
    try {
      confirmed = await api.findCartItems();
      addedSku = undefined;
    } catch {
      throw new CartError("商品已加入购物车，列表刷新失败，请刷新页面查看，勿重复添加");
    }
  }

  function changeCart(change: CartChange) {
    if (change.type === "add" && (change.product.lineKey || change.product.customization))
      return Promise.reject(new CartError("个性化商品请通过设计页面加入购物车"));
    if (change.type === "quantity" && !cartInput.shape.quantity.safeParse(change.quantity).success)
      return Promise.reject(new CartError("商品数量无效"));
    pending.push(change);
    publish();
    return enqueue(async () => {
      try {
        if (!active()) return;
        if (loggedIn) await saveAccount(change);
        else {
          try {
            confirmed = updateGuest(storage(), change);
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
  const actions = {
    reloadCart: () => reloadCart(),
    addToCart: (product: CartProduct) => changeCart({ type: "add", product }),
    removeFromCart: ({ skuId, lineKey }: CartProduct) =>
      changeCart({ type: "remove", skuId, lineKey }),
    modifyCount: ({ skuId, lineKey }: CartProduct, quantity: number) =>
      quantity > 0 ? changeCart({ type: "quantity", skuId, lineKey, quantity }) : Promise.resolve(),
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
      listeners.add(listener);
      if (!started) {
        started = true;
        void reloadCart(true);
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
