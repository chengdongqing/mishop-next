// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import type { ComponentProps } from "react";
import type { DetailProduct } from "@/types/product";
import { createProductUrl } from "@/lib/utils";
import { PublicRouteLocaleProvider } from "@/contexts/public-route-locale";
import { supportedLocales, parseLocale } from "@/i18n/locales";
import Links from "./links";

const route = vi.hoisted(() => ({ path: "", ref: "" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: route.ref }),
  usePathname: () => route.path,
}));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("@/contexts/home-commerce-context", () => ({ useHomeCommerce: () => null }));
vi.mock("@/components/ui/button", () => ({
  ButtonLink: ({ size: _size, children, ...props }: ComponentProps<"a"> & { size: string }) => (
    <a {...props}>{children}</a>
  ),
}));

const fixture = {
  id: 104,
  name: "Phone",
  pictureUrl: "/phone.png",
  staticDetails: null,
  slug: "xiaomi-18-pro-max",
  detailMode: "dynamic",
  detailTemplate: "dynamic:1",
  dynamicTabs: [
    { slug: "overview", label: "Overview", pageId: 1 },
    { slug: "specs", label: "Specs", pageId: 2 },
    { slug: "camera-one", label: "Camera", pageId: 3 },
  ],
  skus: [],
} satisfies DetailProduct;

function render(slug: string | null, locale: string, ref: string, suffix: string) {
  route.path = "/" + locale + "/products/" + ref + suffix;
  route.ref = ref;
  const markup = renderToStaticMarkup(
    <PublicRouteLocaleProvider locale={parseLocale(locale)}>
      <Links product={{ ...fixture, slug }} />
    </PublicRouteLocaleProvider>,
  );
  const root = document.createElement("div");
  root.innerHTML = markup;
  return [...root.querySelectorAll("a")];
}
it("always emits canonical product slugs for all tabs and buy, localized across all four languages; recognizes numeric aliases as active", () => {
  for (const locale of supportedLocales) {
    for (const suffix of ["", "/specs", "/camera-one", "/reviews", "/buy"]) {
      const links = render(fixture.slug, locale, "104", suffix);
      const base = "/" + locale + "/products/xiaomi-18-pro-max";
      expect(links.map((a) => a.getAttribute("href"))).toEqual(
        ["", "/specs", "/camera-one", "/reviews", ...(suffix === "/buy" ? [] : ["/buy"])].map(
          (part) => base + part,
        ),
      );
      expect(
        links.find((a) => a.getAttribute("aria-current") === "page")?.getAttribute("href"),
      ).toBe(suffix === "/buy" ? undefined : base + suffix);
    }
  }
});
it("preserves numeric fallback only for products without slugs and encodes path segments", () => {
  expect(render(null, "en", "104", "").map((a) => a.getAttribute("href"))).toEqual(
    ["", "/specs", "/camera-one", "/reviews", "/buy"].map((s) => "/en/products/104" + s),
  );
  expect(createProductUrl({ id: 104, slug: "literal/slash" })).toBe("/products/literal%2Fslash");
});
