// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { DetailProduct } from "@/types/product";
import PurchaseIsland from "./purchase-island";

const fixture = vi.hoisted(() => ({
  identity: "guest" as "guest" | "authenticated" | "pending",
  user: null as null | { id: number },
  offer: {
    product: { id: 1, skus: [{ id: 2, attributeRevision: 1 }] },
    nativeAvailable: true,
    nativeRequired: true,
  },
}));
vi.mock("@/contexts/user-info-context", () => ({
  useUserInfoStatus: () => fixture.identity,
  useUserInfo: () => fixture.user,
}));
vi.mock("@/services/products", () => ({ readPublicPurchase: async () => fixture.offer }));
vi.mock("@/contexts/product-context", () => ({
  ProductProvider: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("@/contexts/public-route-locale", () => ({ PublicLink: () => null }));
vi.mock("./product-gallery", () => ({ default: () => null }));
vi.mock("./product-content", () => ({
  default: () => <input aria-label="custom draft" defaultValue="" />,
}));

it("keeps the mounted draft through a file-picker focus recheck and resets it only on identity change", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const intro = { id: 1, name: "Fixture", pictureUrl: "/fixture.png" } as DetailProduct;
  const render = () => root.render(<PurchaseIsland introduction={intro} />);
  try {
    await act(async () => render());
    const draft = host.querySelector<HTMLInputElement>('[aria-label="custom draft"]')!;
    expect(draft).not.toBeNull();
    draft.value = "selected content";
    fixture.identity = "pending";
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      render();
    });
    expect(host.querySelector('[aria-label="custom draft"]')).toBe(draft);
    expect(draft.value).toBe("selected content");
    fixture.identity = "guest";
    await act(async () => render());
    expect(host.querySelector('[aria-label="custom draft"]')).toBe(draft);
    fixture.identity = "authenticated";
    fixture.user = { id: 9 };
    await act(async () => render());
    const next = host.querySelector<HTMLInputElement>('[aria-label="custom draft"]')!;
    expect(next).not.toBe(draft);
    expect(next.value).toBe("");
    fixture.identity = "pending";
    fixture.user = null;
    await act(async () => render());
    expect(host.querySelector('[aria-label="custom draft"]')).toBe(next);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    fixture.identity = "guest";
    fixture.user = null;
  }
});
