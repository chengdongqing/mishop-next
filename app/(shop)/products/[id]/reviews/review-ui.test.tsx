// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import Header from "./header";
import ReviewList from "./review-list";
import SatisfactionLevel from "./satisfaction-level";
import type { ComponentProps } from "react";

const mock = vi.hoisted(() => ({
  locale: "ar",
  params: "rating=4&onlyWithPhotos=1",
  replace: vi.fn(),
  findReviews: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/products/5/reviews",
  useRouter: () => ({ replace: mock.replace }),
  useSearchParams: () => new URLSearchParams(mock.params),
  useParams: () => ({ id: "5" }),
}));
vi.mock("next-intl", () => ({ useLocale: () => mock.locale }));
vi.mock("@/i18n/shop/server", () => ({ getShopT: async () => createShopT(mock.locale) }));
vi.mock("@/services/product-reviews", () => ({ findReviews: mock.findReviews }));
vi.mock("@/components/ui/image-preview", () => ({ default: mock.preview }));
vi.mock("next/image", () => ({
  default: ({
    unoptimized: _unoptimized,
    ...props
  }: ComponentProps<"img"> & { unoptimized?: boolean }) => <img {...props} />,
}));

it("retains rating filters, photos-only, paging and original gallery input on the localized review page", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mock.replace.mockClear();
  mock.findReviews.mockReset();
  mock.preview.mockClear();
  const reviews = [
    {
      id: 1,
      user: { name: "Reviewer", avatarUrl: null },
      rating: 4,
      content: "Review text",
      createdAt: new Date("2026-01-02"),
      photoUrls: ["/photo1.png", "/photo2.png"],
    },
    {
      id: 2,
      user: { name: "Reviewer 2", avatarUrl: null },
      rating: 4,
      content: "Second review",
      createdAt: new Date("2026-01-03"),
      photoUrls: ["/photo3.png"],
    },
  ];
  mock.findReviews
    .mockResolvedValueOnce({ page: 1, pages: 2, total: 2, size: 1, data: [reviews[0]] })
    .mockResolvedValueOnce({ page: 2, pages: 2, total: 2, size: 1, data: [reviews[1]] });
  const t = createShopT("ar");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const button = (text: string) =>
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes(text))!;
  try {
    await act(async () =>
      root.render(
        <>
          <Header all={10} ratingsMap={{ 4: 7 }} />
          <ReviewList productId={5} />
        </>,
      ),
    );
    expect(host.querySelector("button[aria-pressed=true]")?.textContent).toContain(
      t("shop.quiteSatisfied"),
    );
    expect(host.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked).toBe(true);
    await act(async () => button(t("shop.verySatisfied")).click());
    expect(mock.replace).toHaveBeenCalledWith("/ar/products/5/reviews?rating=5&onlyWithPhotos=1");
    await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    expect(mock.replace).toHaveBeenCalledWith("/ar/products/5/reviews?rating=4");
    expect(mock.findReviews).toHaveBeenCalledWith({
      productId: 5,
      rating: 4,
      onlyWithPhotos: true,
    });
    const photos = [...host.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')];
    expect(photos).toHaveLength(2);
    await act(async () => photos[1].click());
    expect(mock.preview).toHaveBeenCalledWith(reviews[0].photoUrls, 1);
    expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toContain("4/5");
    await act(async () => button(t("shop.moreReviews")).click());
    expect(mock.findReviews).toHaveBeenLastCalledWith({
      productId: 5,
      rating: 4,
      onlyWithPhotos: true,
      page: 2,
    });
    expect(host.textContent).toContain("Review text");
    expect(host.textContent).toContain("Second review");
    expect(button(t("shop.moreReviews"))).toBeUndefined();
    expect(host.querySelectorAll('button[aria-haspopup="dialog"]')).toHaveLength(3);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("renders an accessible progress bar with the actual rate, not a fixed fraction, in each locale", async () => {
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"] as const) {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      await SatisfactionLevel({ positiveCount: 7, positiveRate: 70, locale }),
    );
    const bar = host.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect(bar.getAttribute("aria-valuenow")).toBe("70");
    expect(bar.getAttribute("aria-label")).toBe(createShopT(locale)("shop.satisfaction"));
    expect(bar.firstElementChild?.getAttribute("style")).toBe("width:70%");
    expect(host.textContent).toContain("70%");
    expect(host.textContent).toContain(createShopT(locale)("shop.satisfiedCount"));
  }
});
