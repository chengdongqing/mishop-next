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
it("every admin page inherits an explicit skeleton route boundary", () => {
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  const pages = walk("app/admin").filter((file) => file.endsWith("/page.tsx"));
  expect(pages.length).toBeGreaterThan(20);
  for (const page of pages) {
    let folder = dirname(page);
    let covered = false;
    while (folder.startsWith("app/admin")) {
      if (existsSync(join(folder, "loading.tsx"))) {
        covered = true;
        break;
      }
      folder = dirname(folder);
    }
    expect(covered, page).toBe(true);
  }
});

it("route wrappers use the real pure default component and a valid semantic variant", () => {
  const exports = readFileSync("components/admin/admin-skeleton.tsx", "utf8");
  expect(exports).toContain("export default function AdminSkeleton");
  expect(exports).not.toContain('"use client"');
  const variants = ["dashboard", "table", "grid", "detail", "resources", "editor", "layer"];
  const walk = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(root, entry.name)) : [join(root, entry.name)],
    );
  for (const file of walk("app/admin").filter((f) => f.endsWith("/loading.tsx"))) {
    const text = readFileSync(file, "utf8");
    expect(text, file).toContain('import AdminSkeleton from "@/components/admin/admin-skeleton"');
    const match = text.match(/<AdminSkeleton variant="([a-z]+)"/);
    expect(match, file).not.toBeNull();
    expect(variants, file).toContain(match?.[1]);
  }
});
