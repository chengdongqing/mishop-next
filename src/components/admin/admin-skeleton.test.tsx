import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import AdminSkeleton, { type AdminSkeletonVariant } from "./admin-skeleton";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
it("renders structured accessible placeholders in every semantic variant", () => {
  const variants: AdminSkeletonVariant[] = [
    "dashboard",
    "table",
    "grid",
    "detail",
    "resources",
    "editor",
    "layer",
    "flash",
    "launch",
    "document",
    "campaign",
    "campaign-list",
    "campaign-select",
    "library",
    "fonts",
    "content",
    "taxonomy",
    "form",
    "import",
    "product",
    "order",
    "customer",
    "roles",
    "audit",
  ];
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
    expect(existsSync(join(dirname(page), "loading.tsx")), page).toBe(true);
    let parent = dirname(dirname(page));
    while (parent.startsWith("src/app/admin")) {
      expect(existsSync(join(parent, "loading.tsx")), `${page}: ${parent}`).toBe(false);
      parent = dirname(parent);
    }
  }
});

it("route wrappers use the real pure default component and a valid semantic variant", () => {
  const exports = readFileSync("src/components/admin/admin-skeleton.tsx", "utf8");
  expect(exports).toContain("export default function AdminSkeleton");
  expect(exports).not.toContain('"use client"');
  const variants = [
    "dashboard",
    "table",
    "grid",
    "detail",
    "resources",
    "editor",
    "layer",
    "flash",
    "launch",
    "document",
    "campaign",
    "campaign-list",
    "campaign-select",
    "library",
    "fonts",
    "content",
    "taxonomy",
    "form",
    "import",
    "product",
    "order",
    "customer",
    "roles",
    "audit",
  ];
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  for (const file of walk("src/app/admin").filter((f) => f.endsWith("/loading.tsx"))) {
    const text = readFileSync(file, "utf8");
    expect(text, file).toContain('import AdminSkeleton from "@/components/admin/admin-skeleton"');
    const match = text.match(/<AdminSkeleton variant="([a-z-]+)"/);
    expect(match, file).not.toBeNull();
    expect(variants, file).toContain(match?.[1]);
  }
});

it("activity and composition routes have their actual semantic regions instead of charts", () => {
  for (const kind of ["flash", "launch"] as const) {
    const html = renderToStaticMarkup(<AdminSkeleton variant={kind} />);
    expect(html).toContain('data-skeleton-region="activity-list"');
    expect(
      readFileSync(
        `src/app/admin/${kind === "flash" ? "flash-sales" : "product-launches"}/loading.tsx`,
        "utf8",
      ),
    ).toContain(`variant="${kind}"`);
  }
  expect(renderToStaticMarkup(<AdminSkeleton variant="campaign" />)).toContain(
    'data-skeleton-region="composition"',
  );
  expect(readFileSync("src/app/admin/customization/font-upload/loading.tsx", "utf8")).toContain(
    'variant="fonts"',
  );
  expect(
    readFileSync("src/customization/features/(admin)/(main)/font-upload/index.tsx", "utf8"),
  ).toContain('initialSkeleton="fonts"');
  expect(readFileSync("src/app/admin/legal/loading.tsx", "utf8")).toContain('variant="document"');
});

it("campaign list and new selector reflect their separate actual table structures", () => {
  const configured = renderToStaticMarkup(<AdminSkeleton variant="campaign-list" />);
  const selecting = renderToStaticMarkup(<AdminSkeleton variant="campaign-select" />);
  expect(configured).toContain('data-skeleton-region="campaign-header"');
  expect(configured.match(/data-skeleton-tab=/g)).toHaveLength(4);
  expect(configured.match(/<th>/g)).toHaveLength(6);
  expect(configured.match(/data-skeleton-thumbnail=/g)).toHaveLength(10);
  expect(configured).toContain("min-width:830px");
  expect(selecting).not.toContain('data-skeleton-region="campaign-tabs"');
  expect(selecting.match(/<th>/g)).toHaveLength(4);
  expect(selecting).toContain("min-width:600px");
  expect(
    readFileSync("src/app/admin/customization/customized-products/new/loading.tsx", "utf8"),
  ).toContain('variant="campaign-select"');
  const css = readFileSync("src/components/admin/admin-skeleton.module.css", "utf8");
  expect(css).toMatch(/\.campaignImage\s*\{\s*inline-size: 76px;\s*block-size: 76px;/);
});
