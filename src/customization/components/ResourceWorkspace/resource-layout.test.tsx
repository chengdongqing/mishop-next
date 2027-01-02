import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vite-plus/test";
import ResourceWorkspace from "./index";
import { ResourceChildrenPanel } from "@pod/components/ResourceChildrenPanel/ResourceChildrenPanel";
import type { IResource } from "@pod/types/resource";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@pod/services/common", () => ({
  deleteRelationResource: vi.fn(),
  fetchRelationResource: vi.fn(),
  modifyRelationResource: vi.fn(),
  orderRelationResource: vi.fn(),
  uploadFile: vi.fn(),
}));

describe("resource management constrained panes", () => {
  it("renders every long-list item without clipping or removing the toolbar", () => {
    const resources = Array.from({ length: 60 }, (_, index) => ({
      id: index + 1,
      name: "Very-long-resource-name-" + "x".repeat(120) + index,
    })) as IResource[];
    const html = renderToStaticMarkup(
      <ResourceWorkspace>
        <div data-resource-pane="categories">
          <div data-resource-category-scroll>Category</div>
        </div>
        <div data-resource-pane="details">
          <input aria-label="category name" />
        </div>
        <div data-resource-pane="assets">
          <ResourceChildrenPanel
            title="Assets"
            extra={<button type="button">Add asset</button>}
            options={resources}
            loading={false}
            renderItem={(item) => <li key={item.id}>{item.name}</li>}
            onChange={() => {}}
          />
        </div>
      </ResourceWorkspace>,
    );
    expect(html).toContain("data-resource-workspace");
    expect(html).toContain("data-resource-category-scroll");
    expect(html).toContain("data-resource-assets-scroll");
    expect(html).toContain("Assets(60)");
    expect(html).toContain("Add asset");
    expect(html.match(/<li>/g)).toHaveLength(60);
    expect(html).toContain(resources[59].name);
  });

  it("all eight real resource screens use the bounded grid and their nested list scroll region", () => {
    for (const category of [
      "cliparts",
      "colors",
      "multicolors",
      "fonts",
      "materials",
      "map-styles",
      "additional-products",
      "additional-options",
    ]) {
      const root = "src/customization/features/(admin)/(main)/" + category + "/";
      const page = readFileSync(root + "index.tsx", "utf8");
      const workspace =
        category === "cliparts"
          ? page
          : readFileSync("src/customization/components/ResourceWorkspace/index.tsx", "utf8");
      if (category !== "cliparts") expect(page).toContain("<ManagedResourceWorkspace");
      expect(workspace).toContain("<ResourceWorkspace>");
      expect(workspace).toContain('data-resource-pane="details"');
      expect(workspace).toContain('data-resource-pane="assets"');
      expect(page).not.toContain("100vh - 220px");
      const form = readFileSync(
        category === "cliparts"
          ? root + "basic-information.tsx"
          : "src/customization/components/ResourceWorkspace/CategoryDetails.tsx",
        "utf8",
      );
      expect(form).not.toContain('minWidth: "300px"');
      const list =
        category === "cliparts" ? readFileSync(root + "category-tree.tsx", "utf8") : workspace;
      if (category !== "cliparts") expect(list).toContain("<ManagedResourceCategoryList");
      const categoryView = readFileSync(
        "src/customization/components/ResourceCategoryList/index.tsx",
        "utf8",
      );
      expect(
        list.includes("data-resource-category-scroll") ||
          categoryView.includes("data-resource-category-scroll"),
      ).toBe(true);
      expect(categoryView).toContain("title={item.name}");
      expect(list).not.toContain("containerSize");
      const child = readFileSync(root + "category-children.tsx", "utf8");
      expect(child).not.toContain("listHeight=");
    }
    const materialModal = readFileSync(
      "src/customization/components/MaterialCategoryDialog.tsx",
      "utf8",
    );
    expect(materialModal).toContain("<FormModal");
    expect(materialModal).toContain("<ResourceCategoryDetails");
    expect(materialModal).toContain("<CategoryChildren");
    const css = readFileSync(
      "src/customization/components/ResourceWorkspace/styles.module.css",
      "utf8",
    );
    expect(css).toContain("grid-template-rows: minmax(0, 1fr)");
    expect(css).toContain("@container (max-width: 800px)");
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(css).toContain("overflow: auto");
    const clipartCss = readFileSync(
      "src/customization/features/(admin)/(main)/cliparts/styles.module.css",
      "utf8",
    );
    expect(clipartCss).not.toContain("min-width: 300px");
  });
});
