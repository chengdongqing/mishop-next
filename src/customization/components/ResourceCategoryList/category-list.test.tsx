// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { useTable } from "@pod/hooks/useTable";
import type { ActionData, Page } from "@pod/utils/request";
import { ManagedResourceWorkspace } from "../ResourceWorkspace";
import { expect, it, vi } from "vite-plus/test";
import ResourceCategoryList, { ManagedResourceCategoryList, ResourceCategoryRow } from "./index";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
const feedback = vi.hoisted(() => ({
  confirm: vi.fn<(options: { onOk: () => Promise<void> }) => void>(),
  success: vi.fn(),
}));
vi.mock("antd", async (importOriginal) => {
  const actual = await importOriginal<typeof import("antd")>();
  return {
    ...actual,
    App: {
      useApp: () => ({
        modal: { confirm: feedback.confirm },
        notification: { success: feedback.success },
      }),
    },
  };
});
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

it("shared management preserves sort, refresh, confirmation and selected-row clearing", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onSelect = vi.fn(),
    onChange = vi.fn();
  const cloneCategory = vi.fn(async () => ({ ok: true as const, data: { id: 3 } }));
  const deleteCategory = vi.fn(async () => ({ ok: true as const, data: true }));
  try {
    await act(async () =>
      root.render(
        <ManagedResourceCategoryList
          categories={props.categories}
          selectedId={1}
          {...{ onSelect, onChange, cloneCategory, deleteCategory }}
        />,
      ),
    );
    const rows = host.querySelectorAll("[data-resource-category-row]");
    expect(rows[0].querySelector("button[aria-pressed]")?.textContent).toBe("Second");
    const copy = rows[0].querySelector<HTMLButtonElement>(
      'button[aria-label="nativeLibrary.copy"]',
    )!;
    await act(async () => copy.click());
    expect(cloneCategory).toHaveBeenCalledExactlyOnceWith(2);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    cloneCategory.mockRejectedValueOnce(new Error("offline"));
    await act(async () => copy.click());
    expect(onChange).toHaveBeenCalledTimes(1);
    await act(async () =>
      rows[1].querySelector<HTMLButtonElement>('button[aria-label="common.delete"]')!.click(),
    );
    expect(deleteCategory).not.toHaveBeenCalled();
    await act(async () => feedback.confirm.mock.calls[0][0].onOk());
    expect(deleteCategory).toHaveBeenCalledExactlyOnceWith(1);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(null);
    expect(onChange).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("pagination state follows the requested page and size before the server responds", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const data = { rows: props.categories, total: 100 };
  let resolve: (value: ActionData<Page<(typeof props.categories)[number]>>) => void = () => {};
  const request = new Promise<ActionData<Page<(typeof props.categories)[number]>>>((done) => {
    resolve = done;
  });
  const service = vi.fn(() => request);
  function Harness() {
    const { pagination } = useTable(service, {
      manual: true,
      pageSize: 20,
      defaultTableData: data,
    });
    return (
      <button onClick={() => pagination.onChange(2, 40)}>
        {pagination.current ?? 1}/{pagination.pageSize}
      </button>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    expect(host.textContent).toBe("1/20");
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toBe("2/40");
    await act(async () => resolve({ ok: true, data }));
    expect(host.textContent).toBe("2/40");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("shared workspace retains create, edit and selected asset behavior", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const refresh = vi.fn();
  const cloneCategory = vi.fn(async () => ({ ok: true as const, data: { id: 3 } }));
  const deleteCategory = vi.fn(async () => ({ ok: true as const, data: true }));
  function Details({ id, onChange }: { id: number | null; onChange(id: number): void }) {
    return <button onClick={() => onChange(9)}>Details {id ?? "new"}</button>;
  }
  function Assets({ categoryId }: { categoryId: number | null }) {
    return <span>Assets {categoryId ?? "new"}</span>;
  }
  try {
    await act(async () =>
      root.render(
        <ManagedResourceWorkspace
          titleKey="nativeLibrary.colorCategories"
          helpUrl="/help"
          loading={false}
          categories={props.categories}
          onChange={refresh}
          BasicInformation={Details}
          CategoryChildren={Assets}
          {...{ cloneCategory, deleteCategory }}
        />,
      ),
    );
    expect(host.querySelector('[data-resource-pane="empty"]')).not.toBeNull();
    const create = Array.from(host.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("nativeLibrary.createCategory"),
    )!;
    await act(async () => create.click());
    expect(host.querySelector('[data-resource-pane="details"]')?.textContent).toBe("Details new");
    expect(host.querySelector('[data-resource-pane="assets"]')?.textContent).toBe("Assets new");
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[data-resource-pane="details"] button')!.click(),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-resource-pane="assets"]')?.textContent).toBe("Assets 9");
    const first = Array.from(host.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")).find(
      (button) => button.textContent === "First",
    )!;
    await act(async () => first.click());
    expect(host.querySelector('[data-resource-pane="assets"]')?.textContent).toBe("Assets 1");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("recovers to a valid page after the last row of a later page disappears", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const service = vi.fn(async (request: { page?: number }) => ({
    ok: true as const,
    data: { rows: request.page === 3 ? [] : props.categories, total: 2 },
  }));
  function Harness() {
    const { pagination, tableData } = useTable(service, {
      manual: true,
      pageSize: 10,
      defaultTableData: { rows: props.categories, total: 30 },
    });
    return (
      <button onClick={() => pagination.onChange(3, 10)}>
        {pagination.current}:{tableData?.rows.length}
      </button>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    await act(async () => host.querySelector("button")!.click());
    await act(async () => vi.advanceTimersByTimeAsync(600));
    await act(async () => vi.advanceTimersByTimeAsync(600));
    expect(service.mock.calls.map(([request]) => request.page)).toEqual([3, 1]);
    expect(host.textContent).toBe("1:2");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
