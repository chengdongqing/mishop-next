// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import NativePurchaseActions from "@pod/features/native-product-preview/NativePurchaseActions";
import type { InlineNativePurchase } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import { beforeEach, afterEach, expect, it, vi } from "vite-plus/test";
import { ProductProvider } from "@/contexts/product-context";
import type { PublicLaunch } from "@/modules/product-launch/read";
import type { DetailProduct, ProductSku } from "@/types/product";
vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));
import ProductContent from "./product-content";
import buttonStyles from "@/components/ui/button/styles.module.css";

const mocks = vi.hoisted(() => ({
  addToCart: vi.fn(),
  readNativePurchase: vi.fn(),
  push: vi.fn(),
  query: "",
  locale: "zh-CN",
  user: null as { id: number } | null,
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
  existsFavorite: vi.fn(),
  offers: [] as unknown[],
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => "/products/1/buy",
  useSearchParams: () => new URLSearchParams(mocks.query),
}));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ addToCart: mocks.addToCart }) }));
vi.mock("@/contexts/user-info-context", () => ({ useUserInfo: () => mocks.user }));
vi.mock("@/services/customization-purchase", () => ({
  readNativePurchase: mocks.readNativePurchase,
}));
vi.mock("./native-gallery-slides", () => ({
  nativeGallerySlides: () => [{ id: "live", label: "Live", slide: null, thumbnail: null }],
}));
vi.mock("./customize-form", () => ({ default: () => null }));
vi.mock("next/dynamic", () => ({
  default: () =>
    function MockNativePreview({
      skuId,
      checkout,
      inline,
    }: {
      skuId: number;
      checkout: boolean;
      inline: InlineNativePurchase;
    }) {
      return (
        <div data-native-form={skuId} data-quantity={inline.quantity}>
          <input aria-label="定制字段" />
          {inline.actionTarget &&
            createPortal(
              <NativePurchaseActions
                preview={<button>预览</button>}
                favorite={inline.favorite}
                fallback={<button disabled={!checkout}>加入购物车</button>}
              />,
              inline.actionTarget,
            )}
        </div>
      );
    },
}));
vi.mock("@/app/(shop)/promotion-actions", () => ({
  listFlashOffers: vi.fn(async () => mocks.offers),
  listProductLaunches: vi.fn(async () => []),
}));
vi.mock("@/services/shipping-address", () => ({
  findShippingAddresses: vi.fn(async () => []),
  submitShippingAddress: vi.fn(),
}));
vi.mock("@/services/favorite-products", () => ({
  addFavoriteProduct: mocks.addFavorite,
  deleteFavoriteProduct: mocks.removeFavorite,
  existsFavoriteProduct: mocks.existsFavorite,
}));
vi.mock("@/components/ui/shop-dialog", () => ({ default: { alert: vi.fn() } }));
vi.mock("./product-gallery", () => ({
  default: ({ live = [] }: { live?: unknown[] }) => <div data-gallery-live={live.length} />,
}));
const sku = (id: number, value: string): ProductSku => ({
  id,
  productId: 1,
  name: value,
  price: "19.99",
  originalPrice: id === 2 ? "29.99" : "19.99",
  stocks: 6,
  limits: 3,
  pictureUrl: "/sample.png",
  gallery: [],
  attributes: [{ name: "颜色", value }],
});
const product: DetailProduct = {
  id: 1,
  name: "测试商品",
  pictureUrl: "/sample.png",
  staticDetails: null,
  skus: [sku(2, "红色"), sku(3, "蓝色")],
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  mocks.addToCart.mockResolvedValue(undefined);
  mocks.readNativePurchase.mockImplementation(async (_productId, skuId) => ({
    offer: {
      kind: "native",
      available: true,
      data: { revision: 1, designRevision: "rev-" + skuId, validationAvailable: true },
    },
    checkout: skuId === 2,
  }));
  mocks.query = "";
  mocks.locale = "zh-CN";
  mocks.offers = [];
  mocks.user = null;
  mocks.addFavorite.mockResolvedValue({ ok: true });
  mocks.removeFavorite.mockResolvedValue({ ok: true });
  mocks.existsFavorite.mockResolvedValue(false);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render(
  props: {
    nativeRequired?: boolean;
    nativeAvailable?: boolean;
    launch?: PublicLaunch | null;
  } = {},
) {
  await act(async () =>
    root.render(
      <ProductProvider product={product}>
        <ProductContent {...props} />
      </ProductProvider>,
    ),
  );
}
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((el) => el.textContent?.trim() === name);
const link = (name: string) =>
  [...host.querySelectorAll("a")].find((el) => el.textContent?.trim() === name);
it("未配置定制的商品保留普通购买和加购流程", async () => {
  await render();
  expect(link("开始定制")).toBeUndefined();
  expect(host.textContent).not.toContain("7天无理由退货");
  expect(host.textContent).not.toContain("7天价格保护");
  expect(link("试用定制预览")).toBeUndefined();
  expect(host.querySelector("[data-selected-unit-price] del")?.textContent).toContain("29.99");
  await act(async () => button("加入购物车")!.click());
  expect(mocks.addToCart).toHaveBeenCalledWith(
    expect.objectContaining({
      productId: 1,
      skuId: 2,
      price: "19.99",
      quantity: 1,
      checked: true,
      stocks: 6,
    }),
  );
  expect(mocks.push).toHaveBeenCalledWith("/cart/success/" + encodeURIComponent("测试商品 红色"));
});
it("published native form and current gallery are inline on buy, and stale SKU response cannot replace current selection", async () => {
  await render({ nativeRequired: true, nativeAvailable: true });
  expect(mocks.readNativePurchase).toHaveBeenCalledWith(1, 2);
  expect(link("开始定制")).toBeUndefined();
  expect(host.textContent).not.toContain("7天无理由退货");
  expect(host.textContent).not.toContain("7天价格保护");
  expect(host.querySelector('[data-native-form="2"]')?.getAttribute("data-quantity")).toBe("1");
  expect(host.querySelector("#custom-purchase-quantity")).toBeNull();
  expect(host.querySelector('[data-gallery-live="1"]')).not.toBeNull();
  expect(button("加入购物车")?.closest("[data-native-purchase-action]")).not.toBeNull();
  expect(host.querySelectorAll("[data-native-purchase-action] button")).toHaveLength(3);
  expect(host.textContent).not.toContain("本地开发测试");
  expect(button("预览")?.closest("[data-native-purchase-action-row]")).toBeNull();
  expect(
    button("加入购物车")
      ?.closest("[data-native-purchase-action-row]")
      ?.querySelector("[data-native-favorite]"),
  ).not.toBeNull();
  expect(host.querySelectorAll("[data-native-favorite]")).toHaveLength(1);
  await act(async () => button("蓝色")!.click());
  expect(mocks.readNativePurchase).toHaveBeenLastCalledWith(1, 3);
  expect(host.querySelector('[data-native-form="2"]')).toBeNull();
  expect(host.querySelector('[data-native-form="3"]')).not.toBeNull();
  expect(button("加入购物车")?.disabled).toBe(true);
  expect(mocks.addToCart).not.toHaveBeenCalled();
  await render({ nativeRequired: true, nativeAvailable: false });
  expect(host.querySelector("[data-native-form]")).toBeNull();
  expect(button("加入购物车")?.disabled).toBe(true);
});

it("only selected SKU is read, unavailable selected SKU never bypasses into ordinary purchase", async () => {
  mocks.readNativePurchase.mockImplementation(async (_productId, skuId) =>
    skuId === 2
      ? {
          offer: {
            kind: "native",
            available: true,
            data: { revision: 1, designRevision: "red", validationAvailable: true },
          },
          checkout: true,
        }
      : null,
  );
  await render({ nativeRequired: true, nativeAvailable: true });
  expect(mocks.readNativePurchase).toHaveBeenCalledExactlyOnceWith(1, 2);
  expect(host.textContent).not.toContain("此规格支持定制下单");
  expect(button("加入购物车")?.disabled).toBe(false);
  await act(async () => button("蓝色")!.click());
  expect(mocks.readNativePurchase).toHaveBeenLastCalledWith(1, 3);
  expect(host.querySelector("[data-native-form]")).toBeNull();
  expect(button("加入购物车")?.disabled).toBe(true);
  expect(mocks.addToCart).not.toHaveBeenCalled();
});
it("普通商品切换规格后仍可加购", async () => {
  await render();
  await act(async () => button("蓝色")!.click());
  expect(button("加入购物车")).toBeDefined();
  expect(host.querySelector("[data-selected-unit-price] del")).toBeNull();
  expect(link("开始定制")).toBeUndefined();
});

it("首页SKU选中自动应用真实活动价，切规格后不保留旧活动", async () => {
  mocks.query = "sku=3";
  const now = Date.now();
  mocks.offers = [
    {
      id: 90,
      sessionId: 1,
      title: "活动90",
      skuId: 3,
      productId: 1,
      name: "测试商品",
      skuName: "蓝色",
      description: null,
      pictureUrl: "/sample.png",
      price: "9.99",
      ordinaryPrice: "19.99",
      remaining: 4,
      perUserLimit: 2,
      attributeRevision: 1,
      startsAt: now - 1000,
      endsAt: now + 60000,
      serverNow: now,
    },
  ];
  await render();
  expect(button("蓝色")?.getAttribute("aria-pressed")).toBe("true");
  expect(link("登录后抢购")).toBeUndefined();
  expect(button("立即抢购")).toBeUndefined();
  expect(host.querySelector("del")?.textContent).toContain("19.99");
  expect(host.querySelector("[data-selected-unit-price] del")?.textContent).toContain("19.99");
  expect(host.textContent).not.toContain("普通销售价");
  const activity = host.querySelector("[data-product-flash-offer]");
  expect(activity?.textContent).toContain("每人限购: 2");
  expect(activity?.textContent).toContain("限时闪购");
  expect(activity?.textContent).toContain("距离结束");
  expect(activity?.textContent).not.toContain("活动剩余");
  expect(activity?.textContent).not.toContain("可留空");
  expect(activity?.querySelector("[role=timer]")).not.toBeNull();
  expect(button("加入购物车")?.classList.contains(buttonStyles.outlined)).toBe(false);
  expect(button("喜欢")?.classList.contains(buttonStyles.outlined)).toBe(true);
  await act(async () => button("加入购物车")!.click());
  expect(mocks.addToCart).toHaveBeenCalledWith(
    expect.objectContaining({ skuId: 3, price: "9.99", flashItemId: 90, flashUnitPrice: "9.99" }),
  );
  await act(async () => button("红色")!.click());
  expect(link("登录后抢购")).toBeUndefined();
  expect(button("加入购物车")).toBeDefined();
  expect(button("加入购物车")?.classList.contains(buttonStyles.outlined)).toBe(false);
});
it("伪造其他活动或SKU链接不展示可抢入口", async () => {
  mocks.query = "sku=3&flash=91";
  const now = Date.now();
  mocks.offers = [
    {
      id: 91,
      sessionId: 1,
      title: "他人商品",
      skuId: 3,
      productId: 99,
      name: "其他",
      skuName: "蓝色",
      description: null,
      pictureUrl: "/sample.png",
      price: "9.99",
      ordinaryPrice: "19.99",
      remaining: 4,
      perUserLimit: 2,
      attributeRevision: 1,
      startsAt: now - 1000,
      endsAt: now + 60000,
      serverNow: now,
    },
  ];
  await render();
  expect(link("登录后抢购")).toBeUndefined();
  expect(host.querySelector("[data-product-flash-offer]")).toBeNull();
  expect(button("加入购物车")).toBeDefined();
});

it("新品首发阻断优先于普通或闪购购买，避免复用活动链接绕开限制", async () => {
  const now = Date.now();
  mocks.query = "sku=3";
  mocks.offers = [
    {
      id: 90,
      sessionId: 1,
      title: "活动",
      skuId: 3,
      productId: 1,
      name: "测试商品",
      skuName: "蓝色",
      description: null,
      pictureUrl: "/sample.png",
      price: "9.99",
      ordinaryPrice: "19.99",
      remaining: 4,
      perUserLimit: 2,
      attributeRevision: 1,
      startsAt: now - 1000,
      endsAt: now + 60000,
      serverNow: now,
    },
  ];
  await render({ launch: { status: "scheduled", startsAt: now + 60000, serverNow: now } });
  expect(host.querySelector("[data-launch-gate]")).not.toBeNull();
  expect(button("加入购物车")).toBeUndefined();
  expect(link("登录后抢购")).toBeUndefined();
  expect(host.querySelector("[data-product-flash-offer]")).toBeNull();
  expect(button("新品尚未开售")?.disabled).toBe(true);
  expect(button("新品尚未开售")?.className).toContain("!h-[54]");
  expect(button("喜欢")?.className).toContain("!h-[54]");
});

it.each(["soldOut", "upcoming"] as const)(
  "活动 %s 不显示第二购买按钮或允许加购",
  async (status) => {
    const now = Date.now();
    mocks.query = "sku=3";
    mocks.offers = [
      {
        id: 90,
        sessionId: 1,
        title: "活动",
        skuId: 3,
        productId: 1,
        name: "测试商品",
        skuName: "蓝色",
        description: null,
        pictureUrl: "/sample.png",
        price: "9.99",
        ordinaryPrice: "19.99",
        remaining: status === "soldOut" ? 0 : 4,
        perUserLimit: 2,
        attributeRevision: 1,
        startsAt: status === "upcoming" ? now + 60000 : now - 1000,
        endsAt: now + 120000,
        serverNow: now,
      },
    ];
    await render();
    expect(button("加入购物车")?.disabled).toBe(true);
    expect(button("立即抢购")).toBeUndefined();
    expect(link("登录后抢购")).toBeUndefined();
    if (status === "soldOut") expect(host.querySelector("del")?.textContent).toContain("19.99");
    await act(async () => button("加入购物车")!.click());
    expect(mocks.addToCart).not.toHaveBeenCalled();
  },
);

it.each(["already-ended", "active", "soldOut"] as const)(
  "expired flash %s hides the activity and restores the ordinary price and add-to-cart payload",
  async (status) => {
    vi.useFakeTimers();
    try {
      const now = Date.now();
      mocks.query = "sku=2";
      mocks.offers = [
        {
          id: 94,
          sessionId: 1,
          title: "即将结束的活动",
          skuId: 2,
          productId: 1,
          name: "测试商品",
          skuName: "红色",
          description: null,
          pictureUrl: "/sample.png",
          price: "9.99",
          ordinaryPrice: "19.99",
          remaining: status === "soldOut" ? 0 : 4,
          perUserLimit: 2,
          attributeRevision: 1,
          startsAt: now - 2000,
          endsAt: now + (status === "already-ended" ? -1 : 1000),
          serverNow: now,
        },
      ];
      await render();
      if (status !== "already-ended") {
        expect(host.querySelector("[data-product-flash-offer]")).not.toBeNull();
        expect(host.textContent).toContain("9.99");
        // Keep returning the original stale snapshot to verify it cannot
        // resurrect an activity after the local authoritative boundary.
        await act(async () => vi.advanceTimersByTimeAsync(1001));
      }
      expect(host.querySelector("[data-product-flash-offer]")).toBeNull();
      expect(host.textContent).not.toContain("活动已结束");
      expect(host.querySelector("[data-selected-unit-price]")?.textContent).toContain("19.99");
      expect(host.querySelector("[data-selected-unit-price] del")?.textContent).toContain("29.99");
      expect(button("加入购物车")?.disabled).toBe(false);
      await act(async () => button("加入购物车")!.click());
      expect(mocks.addToCart).toHaveBeenCalledWith(
        expect.objectContaining({
          skuId: 2,
          price: "19.99",
          flashItemId: null,
          flashUnitPrice: null,
          flashTiming: undefined,
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  },
);

it("shares the same favorite state across native SKU changes without duplicating the favorite action", async () => {
  mocks.user = { id: 5 };
  await render({ nativeRequired: true, nativeAvailable: true });
  const favorite = () => host.querySelector<HTMLButtonElement>("[data-native-favorite]")!;
  expect(favorite().getAttribute("aria-pressed")).toBe("false");
  await act(async () => favorite().click());
  expect(mocks.addFavorite).toHaveBeenCalledExactlyOnceWith(2);
  expect(favorite().getAttribute("aria-pressed")).toBe("true");
  await act(async () => button("蓝色")!.click());
  expect(host.querySelectorAll("[data-native-favorite]")).toHaveLength(1);
  expect(favorite().getAttribute("aria-pressed")).toBe("true");
  expect(mocks.existsFavorite).toHaveBeenCalledTimes(1);
  await act(async () => favorite().click());
  expect(mocks.removeFavorite).toHaveBeenCalledExactlyOnceWith(1);
  expect(favorite().getAttribute("aria-pressed")).toBe("false");
});

it("pending published customization shows an accessible skeleton instead of a text-disabled purchase button, actual missing design still fails closed", async () => {
  let finish: (value: null) => void = () => {};
  mocks.readNativePurchase.mockReturnValueOnce(
    new Promise<null>((resolve) => {
      finish = resolve;
    }),
  );
  await render({ nativeRequired: true, nativeAvailable: true });
  const gate = host.querySelector("[data-native-purchase-action]")!;
  const pending = gate.querySelector("[data-native-action-skeleton]");
  expect(pending?.getAttribute("aria-busy")).toBe("true");
  expect(pending?.textContent).toBe("");
  expect(gate.querySelector("button")).toBeNull();
  await act(async () => finish(null));
  expect(gate.querySelector("[data-native-action-skeleton]")).toBeNull();
  expect(button("加入购物车")?.disabled).toBe(true);
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
});

it("translated SKU labels select the canonical SKU ID without changing option identity", async () => {
  mocks.locale = "en";
  const localized: DetailProduct = {
    ...product,
    name: "English product",
    attributeTranslations: {
      en: { 颜色: { name: "Color", values: { 红色: "Red", 蓝色: "Blue" } } },
    },
    skus: [
      { ...product.skus[0], displayName: "Red option" },
      { ...product.skus[1], displayName: "Blue option" },
    ],
  };
  await act(async () =>
    root.render(
      <ProductProvider product={localized}>
        <ProductContent />
      </ProductProvider>,
    ),
  );
  expect(host.textContent).toContain("Choose Color");
  expect(button("Red")?.getAttribute("aria-pressed")).toBe("true");
  await act(async () => button("Blue")!.click());
  expect(button("Blue")?.getAttribute("aria-pressed")).toBe("true");
  await act(async () => button("Add to cart")!.click());
  expect(mocks.addToCart).toHaveBeenCalledWith(
    expect.objectContaining({ productId: 1, skuId: 3, skuName: "Blue option" }),
  );
});
