import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import AdminSkeleton, { type AdminSkeletonVariant } from "./admin-skeleton";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
it("renders structured accessible placeholders in every semantic variant", () => {
  const variants: AdminSkeletonVariant[] = ["editor", "layer", "library", "fonts"];
  for (const variant of variants) {
    const markup = renderToStaticMarkup(<AdminSkeleton variant={variant} />);
    expect(markup).toContain(`data-admin-skeleton="${variant}"`);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('class="sr-only"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup.match(/<span\b/g)!.length).toBeGreaterThan(4);
    expect(markup).not.toContain("<button");
  }
});
it("each admin route owns its fallback rather than inheriting the dashboard", () => {
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  const pages = walk("src/app/admin").filter((file) => file.endsWith("/page.tsx"));
  expect(pages.length).toBeGreaterThan(20);
  for (const page of pages) {
    if (page.includes("/@detail/")) {
      const source = readFileSync(page, "utf8");
      if (page.endsWith("/@detail/page.tsx")) {
        expect(source).toContain('from "./default"');
        expect(readFileSync(join(dirname(page), "default.tsx"), "utf8")).toContain("return null");
      } else {
        const target = source.match(/from "(\.\.\/[^"]+\/page)"/);
        expect(target, page).not.toBeNull();
        expect(pages.map((p) => resolve(p))).toContain(resolve(dirname(page), target![1] + ".tsx"));
      }
      continue;
    }
    const ownsRouteLoading = existsSync(join(dirname(page), "loading.tsx"));
    if (page === "src/app/admin/plugins/page.tsx") {
      expect(readFileSync(page, "utf8")).toContain(
        'redirect("/admin/customization/customized-products")',
      );
      continue;
    }
    if (!ownsRouteLoading) {
      // Prefer an explicit content boundary when the static page shell can
      // render before the data: a second route-level fallback would hide it.
      const source = readFileSync(page, "utf8");
      expect(source, page).toContain("<Suspense");
      expect(source, page).toContain("fallback={");
    }
    let parent = dirname(dirname(page));
    while (parent.startsWith("src/app/admin")) {
      expect(existsSync(join(parent, "loading.tsx")), `${page}: ${parent}`).toBe(false);
      parent = dirname(parent);
    }
  }
});

it("overview displays the real heading and view controls before its statistics boundary", () => {
  const source = readFileSync("src/app/admin/(overview)/page.tsx", "utf8");
  expect(existsSync("src/app/admin/(overview)/loading.tsx")).toBe(false);
  const suspense = source.indexOf("<Suspense");
  expect(suspense).toBeGreaterThan(source.indexOf("<AdminPageHeader"));
  expect(suspense).toBeGreaterThan(source.indexOf("<RouteSegmentedControl"));
  expect(source.slice(suspense, source.indexOf("</Suspense>"))).toMatch(
    /<OrderOverview\s+period=\{period\}\s+canOpen=\{canOpen\}/,
  );
  expect(source).toContain("<ProductOverview canOpen={canOpen}");
});

it("route wrappers use the real pure default component and a valid semantic variant", () => {
  const exports = readFileSync("src/components/admin/admin-skeleton.tsx", "utf8");
  expect(exports).toContain("export default function AdminSkeleton");
  expect(exports).not.toContain('"use client"');
  const variants = ["resources", "editor", "layer", "library", "fonts"];
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  for (const file of walk("src/app/admin").filter((f) => f.endsWith("/loading.tsx"))) {
    const text = readFileSync(file, "utf8");
    expect(text, file).toMatch(
      /import Admin(?:Skeleton|PageLoading) from "@\/components\/admin\/admin-(?:skeleton|page-loading)"/,
    );
    const match = text.match(/<Admin(?:Skeleton|PageLoading)\s+variant="([a-z-]+)"/);
    expect(match, file).not.toBeNull();
    expect(variants, file).toContain(match?.[1]);
  }
});

it("activity and composition routes have their actual semantic regions instead of charts", () => {
  for (const path of ["flash-sales", "product-launches"]) {
    const page = readFileSync("src/app/admin/" + path + "/page.tsx", "utf8");
    expect(page).toMatch(/fallback=\{\s*<(FlashAdmin|LaunchEditor) loading/);
    expect(readFileSync("src/app/admin/" + path + "/editor.tsx", "utf8")).toContain(
      "<CollectionRecords",
    );
  }
  expect(readFileSync("src/app/admin/customization/font-upload/loading.tsx", "utf8")).toContain(
    'variant="fonts"',
  );
  expect(
    readFileSync("src/customization/features/(admin)/(main)/font-upload/index.tsx", "utf8"),
  ).toContain('variant="fonts"');
  expect(readFileSync("src/app/admin/legal/page.tsx", "utf8")).toContain("fallback={<LegalEditor");
});

it("uses the actual binding list and modal while product data streams", () => {
  const base = "src/app/admin/customization/customized-products/";
  expect(readFileSync(base + "(list)/page.tsx", "utf8")).toMatch(
    /fallback=\{\s*<ProductBindingTable\s+loading/,
  );
  expect(readFileSync(base + "new/page.tsx", "utf8")).toMatch(
    /fallback=\{\s*<ProductPicker\s+loading/,
  );
  expect(readFileSync(base + "[id]/page.tsx", "utf8")).toContain("<StepCard");
});
