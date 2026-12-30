// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, vi, expect } from "vite-plus/test";
import type { RecommendedProduct, SearchProduct } from "@/types/product";
const mock = vi.hoisted(() => ({ add: vi.fn(async () => {}), alert: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ addToCart: mock.add }) }));
vi.mock("@/components/ui/shop-dialog", () => ({ default: { alert: mock.alert } }));
vi.mock("@/services/products", () => ({ findRecommendedProducts: vi.fn() }));
vi.mock("@/contexts/home-commerce-context", () => ({ useHomeCommerce: () => null }));
import { ProductGrid, ProductCarousel } from "./recommend-products";
import ProductList from "@/app/(shop)/search/product-list";
import { PublicRouteLocaleProvider } from "@/contexts/public-route-locale";
import styles from "./storefront-product-card.module.css";
import { productCardStyles } from "./storefront-product-card";
const p: RecommendedProduct = {
  productId: 1,
  productName: "Phone",
  productSlug: "phone",
  skuId: 11,
  skuName: "Black",
  fullName: "Phone Black",
  pictureUrl: "/logo.png",
  price: "49.00",
  originalPrice: "120.00",
  ordinaryPrice: "100.00",
  flashItemId: 8,
  flashUnitPrice: "49.00",
  attributeRevision: 2,
  reviews: 3,
  stocks: 2,
  limits: 1,
};
const s: SearchProduct = {
  id: 1,
  name: "Phone",
  slug: "phone",
  pictureUrl: "/logo.png",
  pictureUrls: ["/logo.png", "/logo2.png"],
  price: "100.00",
  originalPrice: "120.00",
  availability: "available",
};
it("cart recommendations use consistent cards, only show valid comparison and preserve active SKU quote in ordinary add", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ProductGrid
          products={[
            p,
            {
              ...p,
              skuId: 12,
              flashItemId: null,
              flashUnitPrice: null,
              price: "100.00",
              originalPrice: "100.00",
              requiresDetails: true,
            },
          ]}
        />,
      ),
    );
    const cards = host.querySelectorAll("[data-recommendation-card]");
    expect(cards).toHaveLength(2);
    expect(cards[0].classList.contains(styles.card)).toBe(true);
    expect(cards[0].classList.contains(styles.recommendCard)).toBe(true);
    expect(cards[0].hasAttribute("data-recommendation-action-active")).toBe(false);
    expect(cards[1].hasAttribute("data-recommendation-action-active")).toBe(false);
    expect(cards[0].querySelector("." + styles.imageSlot + " > img")).not.toBeNull();
    expect(cards[0].querySelector("del")?.textContent).toContain("100");
    expect(cards[1].querySelector("del")).toBeNull();
    expect(cards[1].querySelector("a:last-child")?.textContent).not.toBe("加入购物车");
    const add = cards[0].querySelector("button")!;
    await act(async () => add.click());
    expect(mock.add).toHaveBeenCalledWith(
      expect.objectContaining({
        skuId: 11,
        attributeRevision: 2,
        flashItemId: 8,
        price: "49.00",
        flashUnitPrice: "49.00",
        quantity: 1,
        checked: true,
      }),
    );
    expect(add.textContent).toContain("成功加入购物车");
    expect(cards[0].getAttribute("data-recommendation-action-active")).toBe("true");
    await act(async () => vi.advanceTimersByTimeAsync(1500));
    expect(add.textContent).toContain("加入购物车");
    expect(cards[0].hasAttribute("data-recommendation-action-active")).toBe(false);
    await act(async () => root.render(<ProductGrid products={[p]} />));
    expect(host.querySelector("[data-recommendation-card]")).not.toBeNull();
    expect(host.querySelector("li")?.classList.contains(styles.card)).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it("only keyword-result cards receive the search attribution marker; category cards do not", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ProductList products={[s]} />));
    expect(host.querySelector("a[data-keyword-search-result]")).toBeNull();
    await act(async () => root.render(<ProductList products={[s]} fromKeywordSearch />));
    expect(
      host
        .querySelector("a[data-keyword-search-result]")
        ?.getAttribute("data-keyword-search-result"),
    ).toBe("true");
    expect(host.querySelector("button[data-keyword-search-result]")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("search result retains links, thumbnails and selected state, shares visual class and truthful price comparison", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ProductList
          products={[
            s,
            {
              ...s,
              id: 2,
              name: "Earbud",
              slug: "earbud",
              price: "100",
              originalPrice: "99",
              availability: "sold-out",
            },
          ]}
        />,
      ),
    );
    expect(
      host
        .querySelector("[data-search-results]")
        ?.classList.contains(
          productCardStyles.searchGrid.split(" ").find((value) => value.includes("208px"))!,
        ),
    ).toBe(true);
    const first = host.querySelector("[data-search-results] > li")!;
    expect(first.classList.contains(styles.card)).toBe(true);
    expect(first.classList.contains(styles.recommendCard)).toBe(false);
    expect(first.querySelector("." + styles.imageSlot + " > img")).not.toBeNull();
    expect(first.querySelector("del")?.textContent).toContain("120");
    expect(host.querySelectorAll("del")).toHaveLength(1);
    expect(host.querySelector("[data-search-results] > li:nth-child(2)")?.textContent).toContain(
      "缺货",
    );
    const thumbnail = [...first.querySelectorAll("button")][1];
    await act(async () => thumbnail.click());
    expect(thumbnail.getAttribute("aria-pressed")).toBe("true");
    expect(first.querySelector("img")?.getAttribute("src")).toMatch(/\/logo2\.png$/);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("carousel uses the same full-size recommendation card, unavailable CTA is disabled but not forced visible", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    const unavailable = { ...p, flashIssue: "超出闪购限购数量" };
    const rows = [
      unavailable,
      ...Array.from({ length: 5 }, (_, i) => ({ ...p, skuId: 20 + i, productId: 20 + i })),
    ];
    await act(async () => root.render(<ProductCarousel products={rows.slice(0, 5)} />));
    expect(host.querySelectorAll("[data-recommendation-card]")).toHaveLength(5);
    expect(host.querySelector("." + styles.recommendCarousel)).toBeNull();
    expect(host.querySelectorAll("button[aria-pressed]")).toHaveLength(0);
    await act(async () => root.render(<ProductCarousel products={rows} />));
    expect(host.querySelectorAll("button[aria-pressed]")).toHaveLength(2);
    const carousel = host.querySelector("." + styles.recommendCarousel);
    expect(carousel).not.toBeNull();
    expect(carousel?.querySelectorAll(":scope > li")).toHaveLength(2);
    const card = carousel?.querySelector("[data-recommendation-card]") as HTMLElement;
    expect(card.classList.contains(styles.recommendCard)).toBe(true);
    expect(card.hasAttribute("data-recommendation-action-active")).toBe(false);
    expect(card.querySelector("button")?.disabled).toBe(true);
    expect(card.querySelector("." + styles.footer)?.textContent).toContain("超出闪购限购数量");
    expect(card.querySelector("a")?.getAttribute("aria-describedby")).toBeTruthy();
    expect(carousel?.querySelector("[aria-hidden=true]")).not.toBeNull();
    expect(carousel?.getAttribute("style")).not.toContain("320px");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("localized category cards use the regular product route", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <PublicRouteLocaleProvider locale="zh-CN">
          <ProductList
            products={[s, { ...s, id: 2, slug: "ultra" }, { ...s, id: 3, slug: "older" }]}
          />
        </PublicRouteLocaleProvider>,
      ),
    );
    expect(
      Array.from(host.querySelectorAll("li > a"), (link) => link.getAttribute("href")),
    ).toEqual(["/zh-CN/products/phone", "/zh-CN/products/ultra", "/zh-CN/products/older"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
