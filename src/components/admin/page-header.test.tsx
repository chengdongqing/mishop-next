import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import AdminPageHeader, { AdminPageHeaderFrame, adminWorkspacePageClass } from "./page-header";
it("the matched catalog and workspace headers preserve one semantic heading and actual actions", () => {
  for (const variant of ["catalog", "workspace"] as const) {
    const html = renderToStaticMarkup(
      <AdminPageHeader
        variant={variant}
        title="Title"
        description="Description"
        actions={<button>Save</button>}
      />,
    );
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Description");
    expect(html).toContain("<button>Save</button>");
    expect(html).toContain("admin-page-hero");
  }
});
it("skeleton and actual page can share the same frame without duplicated or visible skeleton heading", () => {
  const html = renderToStaticMarkup(
    <div className={adminWorkspacePageClass}>
      <AdminPageHeaderFrame
        variant="workspace"
        heading={<span data-placeholder />}
        actions={<span />}
        data-skeleton-region="campaign-header"
      />
    </div>,
  );
  expect(html).toContain('data-skeleton-region="campaign-header"');
  expect(html).not.toContain("<h1");
  expect(html).toContain("admin-page-hero");
});
