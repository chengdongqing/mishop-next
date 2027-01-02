// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { NextIntlClientProvider } from "next-intl";
import { shopPrice } from "@/i18n/shop/messages";
import VariantPreview, { previewSkus } from "./variant-preview";
import type { Row } from "./variant-row";

vi.mock("@/components/admin/antd-provider", () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("antd", () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  Button: ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  Modal: ({
    open,
    children,
    onCancel,
  }: {
    open: boolean;
    children: React.ReactNode;
    onCancel: () => void;
  }) =>
    open ? (
      <div role="dialog">
        <button onClick={onCancel}>close</button>
        {children}
      </div>
    ) : null,
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const row = (
  key: string,
  values: string[],
  price: string,
  pictureUrl: string,
  stocks = "4",
): Row => ({
  key,
  values,
  price,
  pictureUrl,
  stocks,
  name: key,
  gallery: [],
  originalPrice: "699",
  costPrice: "private",
  limits: "",
});
const rows = [
  { ...row("Black 128", ["黑色", "128GB"], "399", "/black.png"), id: 12 },
  { ...row("Blue 256", ["蓝色", "256GB"], "499", "/blue.png"), gallery: ["/blue.png"] },
  row("Blue 128", ["蓝色", "128GB"], "388", "/sold.png", "0"),
  row("Invalid", ["", "256GB"], "", ""),
];
const axes = ["颜色", "容量"];
const attributes = {
  en: {
    颜色: { name: "Color", values: { 黑色: "Black", 蓝色: "Blue" } },
    容量: { name: "Storage" },
  },
};

it("converts unsaved valid SKU values without touching source rows or exposing cost", () => {
  const original = JSON.stringify(rows);
  const skus = previewSkus(rows, axes, "/fallback.png", "en");
  expect(skus).toHaveLength(3);
  expect(skus[1]).toMatchObject({ id: 14, price: "499", gallery: ["/blue.png"], stocks: 4 });
  expect(skus[1]).not.toHaveProperty("costPrice");
  expect(JSON.stringify(rows)).toBe(original);
  expect(previewSkus(rows, ["", "容量"], "", "en")).toEqual([]);
});
it("opens read-only preview, switches real options, picture and price, closes with source unchanged", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const click = async (button: HTMLElement) => act(async () => button.click());
  try {
    const original = JSON.stringify(rows);
    await act(async () =>
      root.render(
        <NextIntlClientProvider locale="en" messages={{}}>
          <VariantPreview
            rows={rows}
            axes={axes}
            attributeTranslations={attributes}
            name="手机"
            description=""
            photo="/fallback.png"
            translations={{ en: { name: "Phone" } }}
            locale="en"
          />
        </NextIntlClientProvider>,
      ),
    );
    await click(host.querySelector("button")!);
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector(".storefront")?.className).toBe("storefront");
    expect(dialog.querySelector<HTMLElement>(".storefront")?.style.background).toMatch(
      /^(?:none|transparent)$/,
    );
    expect(dialog.querySelector(".shop-panel")).not.toBeNull();
    expect(dialog.textContent).toContain(shopPrice("en", "399"));
    expect(dialog.querySelector('img[src="/black.png"]')).not.toBeNull();
    expect(dialog.textContent).toContain("Phone");
    expect(dialog.textContent).not.toContain("private");
    const blue = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Blue")!;
    expect(blue.classList.contains("enabled:hover:border-[var(--action-text)]")).toBe(true);
    await click(blue);
    expect(dialog.textContent).toContain(shopPrice("en", "499"));
    expect([...dialog.querySelectorAll('[role="status"]')].map((el) => el.textContent)).toEqual([
      "Incomplete variants are excluded from the preview.",
    ]);
    expect(dialog.querySelector('img[src="/blue.png"]')).not.toBeNull();
    expect(blue.getAttribute("aria-pressed")).toBe("true");
    const black = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Black")!;
    await click(black);
    expect(dialog.textContent).toContain(shopPrice("en", "399"));
    await click(dialog.querySelector("button")!);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(JSON.stringify(rows)).toBe(original);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("uses one color gallery across capacities and retains a separately overridden SKU", () => {
  const sameColorRows = [
    row("Black 128", ["黑色", "128GB"], "399", "/legacy1.png"),
    row("Black 256", ["黑色", "256GB"], "499", "/legacy2.png"),
    { ...row("Black 512", ["黑色", "512GB"], "599", "/special.png"), mediaOverride: true },
    row("Blue 128", ["蓝色", "128GB"], "399", "/legacy3.png"),
  ];
  const result = previewSkus(sameColorRows, axes, "/fallback.png", "en", {
    axis: "颜色",
    groups: [
      { value: "黑色", pictureUrl: "/black.png", gallery: ["/black2.png", "/black2.png"] },
      { value: "蓝色", pictureUrl: "/blue.png", gallery: ["/blue.png"] },
    ],
  });
  expect(
    result.map((sku) => ({ picture: sku.pictureUrl, gallery: sku.gallery, price: sku.price })),
  ).toEqual([
    { picture: "/black.png", gallery: ["/black.png", "/black2.png"], price: "399" },
    { picture: "/black.png", gallery: ["/black.png", "/black2.png"], price: "499" },
    { picture: "/special.png", gallery: [], price: "599" },
    { picture: "/blue.png", gallery: ["/blue.png"], price: "399" },
  ]);
});
