import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import ShopSkeleton, { type ShopSkeletonVariant } from "./index";
it("uses semantic placeholders only, and never fake interactive controls", () => {
  const variants: ShopSkeletonVariant[] = [
    "neutral",
    "home",
    "search",
    "search-results",
    "filters",
    "cart",
    "checkout",
    "payment",
    "success",
    "product",
    "introduction",
    "specifications",
    "reviews",
    "review-list",
    "videos",
    "orders",
    "order-list",
    "order-detail",
    "addresses",
    "favorites",
    "user",
    "account",
    "account-profile",
    "account-devices",
    "account-privacy",
    "document",
    "customize",
  ];
  for (const variant of variants) {
    const html = renderToStaticMarkup(<ShopSkeleton variant={variant} />);
    expect(html).toContain(`data-shop-skeleton="${variant}"`);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/<(?:button|input|a)\b/);
  }
});
it("distinct route boundaries prevent inheriting home or spinner loading", () => {
  const paths = {
    "app/(shop)/search/loading.tsx": "search",
    "app/(shop)/cart/(cart)/loading.tsx": "cart",
    "app/(shop)/cart/checkout/loading.tsx": "checkout",
    "app/(shop)/orders/pay/(payment)/loading.tsx": "payment",
    "app/(shop)/orders/(list)/loading.tsx": "orders",
    "app/(shop)/orders/[id]/loading.tsx": "order-detail",
    "app/[locale]/products/[id]/buy/loading.tsx": "product",
    "app/[locale]/products/[id]/specs/loading.tsx": "specifications",
    "app/[locale]/products/[id]/reviews/loading.tsx": "reviews",
    "app/[locale]/category/[id]/loading.tsx": "search",
    "app/[locale]/legal/[kind]/loading.tsx": "document",
    "app/account/devices/loading.tsx": "account-devices",
    "app/account/profile/loading.tsx": "account-profile",
  };
  for (const [path, variant] of Object.entries(paths)) {
    expect(existsSync(path), path).toBe(true);
    expect(readFileSync(path, "utf8"), path).toContain(`variant="${variant}"`);
  }
  expect(readFileSync("app/(shop)/search/page.tsx", "utf8")).toContain('variant="search-results"');
  expect(readFileSync("app/(shop)/orders/(list)/page.tsx", "utf8")).toContain(
    'variant="order-list"',
  );
  const frame = renderToStaticMarkup(<ShopSkeleton variant="product" frame />),
    inner = renderToStaticMarkup(<ShopSkeleton variant="product" />);
  expect(frame.length).toBeGreaterThan(inner.length);
});

it("keeps storefront page skeletons isolated from descendant routes", () => {
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  for (const root of ["app/(shop)", "app/[locale]", "app/account"]) {
    for (const file of walk(root).filter((file) => file.endsWith("/loading.tsx"))) {
      expect(
        walk(dirname(file)).filter((page) => page.endsWith("/page.tsx")),
        file,
      ).toEqual([join(dirname(file), "page.tsx")]);
    }
  }
});
