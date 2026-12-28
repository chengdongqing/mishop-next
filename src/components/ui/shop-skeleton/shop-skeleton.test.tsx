import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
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
    "src/app/(shop)/search/loading.tsx": "search",
    "src/app/(shop)/cart/(cart)/loading.tsx": "cart",
    "src/app/(shop)/cart/checkout/loading.tsx": "checkout",
    "src/app/(shop)/orders/pay/(payment)/loading.tsx": "payment",
    "src/app/(shop)/(account-center)/orders/(list)/loading.tsx": "orders",
    "src/app/(shop)/(account-center)/orders/[id]/loading.tsx": "order-detail",
    "src/app/(shop)/(account-center)/orders/reviews/(list)/loading.tsx": "orders",
    "src/app/(shop)/(account-center)/user/(home)/loading.tsx": "user",
    "src/app/(shop)/(account-center)/user/addresses/loading.tsx": "addresses",
    "src/app/(shop)/(account-center)/user/favorites/loading.tsx": "favorites",
    "src/app/[locale]/products/[id]/buy/loading.tsx": "product",
    "src/app/[locale]/products/[id]/(details)/(overview)/loading.tsx": "introduction",
    "src/app/[locale]/products/[id]/(details)/specs/loading.tsx": "specifications",
    "src/app/[locale]/products/[id]/(details)/reviews/loading.tsx": "reviews",
    "src/app/[locale]/category/[id]/loading.tsx": "search",
    "src/app/[locale]/legal/[kind]/loading.tsx": "document",
    "src/app/account/devices/loading.tsx": "account-devices",
    "src/app/account/profile/loading.tsx": "account-profile",
  };
  for (const [path, variant] of Object.entries(paths)) {
    expect(existsSync(path), path).toBe(true);
    expect(readFileSync(path, "utf8"), path).toContain(`variant="${variant}"`);
  }
  // All presentation routes share the product shell. Their leaf fallbacks
  // must never redraw the static header/navigation as a page skeleton.
  const productRoot = "src/app/[locale]/products/[id]";
  expect(readFileSync(productRoot + "/layout.tsx", "utf8")).toContain("<ProductFrame");
  for (const leaf of ["buy", "(details)/(overview)", "(details)/specs", "(details)/reviews"]) {
    expect(readFileSync(productRoot + "/" + leaf + "/loading.tsx", "utf8")).not.toContain(" frame");
    expect(readFileSync(productRoot + "/" + leaf + "/page.tsx", "utf8")).not.toContain(
      "<ProductFrame",
    );
  }
  expect(readFileSync("src/app/(shop)/search/page.tsx", "utf8")).toContain(
    'variant="search-results"',
  );
  expect(readFileSync("src/app/(shop)/(account-center)/orders/(list)/page.tsx", "utf8")).toContain(
    'variant="order-list"',
  );
  const frame = renderToStaticMarkup(<ShopSkeleton variant="product" frame />),
    inner = renderToStaticMarkup(<ShopSkeleton variant="product" />);
  expect(frame.length).toBeGreaterThan(inner.length);
  // The product skeleton keeps the same desktop gallery track and gap as the
  // purchase page, rather than shifting the right-hand panel upon readiness.
  const purchaseColumns = "grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-5";
  expect(inner).toContain(purchaseColumns);
  expect(readFileSync("src/app/[locale]/products/[id]/buy/page.tsx", "utf8")).toContain(
    purchaseColumns,
  );
});

it("keeps storefront page skeletons isolated from descendant routes", () => {
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  for (const root of ["src/app/(shop)", "src/app/[locale]", "src/app/account"]) {
    for (const file of walk(root).filter((file) => file.endsWith("/loading.tsx"))) {
      expect(
        walk(dirname(file)).filter((page) => {
          if (!page.endsWith("/page.tsx")) return false;
          if (!page.includes("/@detail/")) return true;
          const source = readFileSync(page, "utf8");
          if (page.endsWith("/@detail/page.tsx")) {
            expect(source).toContain('from "./default"');
            expect(readFileSync(join(dirname(page), "default.tsx"), "utf8")).toContain(
              "return null",
            );
          } else {
            const target = source.match(/from "(\.\.\/[^"]+\/page)"/);
            expect(target, page).not.toBeNull();
            expect(existsSync(resolve(dirname(page), target![1] + ".tsx")), page).toBe(true);
          }
          return false;
        }),
        file,
      ).toEqual([join(dirname(file), "page.tsx")]);
    }
  }
});

it("all account-center route loading states are confined to the persistent panel", () => {
  for (const path of [
    "orders/(list)",
    "orders/[id]",
    "orders/reviews/(list)",
    "orders/reviews/[id]",
    "user/(home)",
    "user/addresses",
    "user/favorites",
  ]) {
    expect(readFileSync(`src/app/(shop)/(account-center)/${path}/loading.tsx`, "utf8")).toContain(
      "contentOnly",
    );
  }
});
