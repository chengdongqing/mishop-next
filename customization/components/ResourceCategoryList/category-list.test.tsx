// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import ResourceCategoryList, { ResourceCategoryRow } from "./index";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
const props = {
  categories: [
    { id: 1, name: "First" },
    { id: 2, name: "Second" },
  ],
  selectedId: 1,
  onSearch: vi.fn(),
  onSelect: vi.fn(),
  onDelete: vi.fn(),
  onClone: vi.fn(),
};
it("keeps search, local scroll and selected state; paginated lists have separate pagination", () => {
  const local = renderToStaticMarkup(<ResourceCategoryList {...props} />);
  expect(local).toContain("data-resource-category-scroll");
  expect(local).toContain('aria-pressed="true"');
  expect(local).not.toContain("data-resource-pagination");
  const paged = renderToStaticMarkup(
    <ResourceCategoryList
      {...props}
      pagination={{ current: 1, total: 60, pageSize: 20, onChange: vi.fn() }}
    />,
  );
  expect(paged).toContain("data-resource-pagination");
  expect(paged).toContain("data-resource-category-scroll");
});
it("select, copy and delete callbacks use the selected row identity independently", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () => root.render(<ResourceCategoryList {...props} />));
    const second = host.querySelectorAll("[data-resource-category-row]")[1];
    await act(async () => second.querySelector<HTMLButtonElement>("button[aria-pressed]")!.click());
    await act(async () =>
      second.querySelector<HTMLButtonElement>('button[aria-label="nativeLibrary.copy"]')!.click(),
    );
    await act(async () =>
      second.querySelector<HTMLButtonElement>('button[aria-label="common.delete"]')!.click(),
    );
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(2);
    expect(props.onClone).toHaveBeenCalledExactlyOnceWith(2);
    expect(props.onDelete).toHaveBeenCalledExactlyOnceWith(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("tree rows preserve an independent add-child action and do not select the category when copying or adding", async () => {
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    onAddChild = vi.fn(),
    onSelect = vi.fn(),
    onDelete = vi.fn(),
    onClone = vi.fn();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () =>
      root.render(
        <ResourceCategoryRow
          item={{ id: 7, name: "Parent" }}
          selected
          tree
          {...{ onAddChild, onSelect, onDelete, onClone }}
        />,
      ),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="nativeLibrary.addChild"]')!.click(),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="nativeLibrary.copy"]')!.click(),
    );
    expect(onAddChild).toHaveBeenCalledExactlyOnceWith(7);
    expect(onClone).toHaveBeenCalledExactlyOnceWith(7);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
