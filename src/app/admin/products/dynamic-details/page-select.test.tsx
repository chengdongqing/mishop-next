// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import PageSelect from "./page-select";
import { dynamicCatalogQuery } from "@/modules/admin/dynamic-page/catalog-contract";
import type { DynamicPageSummary } from "@/modules/admin/dynamic-page/contracts";
const mocks = vi.hoisted(() => ({ query: vi.fn(), summary: vi.fn() }));
vi.mock("../[id]/dynamic-page-actions", () => ({
  readDynamicCatalogPages: mocks.query,
  readDynamicPageSummary: mocks.summary,
}));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/components/admin/admin-select", () => ({
  default: ({
    options,
    value,
    onOpenChange,
    onChange,
    onSearch,
    labelRender,
  }: {
    options: { label: string; value: string }[];
    value: string;
    onOpenChange: (v: boolean) => void;
    onChange: (id: string) => void;
    onSearch: (q: string) => void;
    labelRender: (props: { label?: string; value: string }) => React.ReactNode;
  }) => (
    <div>
      <button data-open="" onClick={() => onOpenChange(true)}>
        Open
      </button>
      <input data-search="" onChange={(e) => onSearch(e.target.value)} />
      <span data-selected="">{labelRender({ value })}</span>
      {options.map((o) => (
        <button key={o.value} data-candidate="" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  ),
}));
it("uses shared catalog query at page size ten, resolves an out-of-window selection and searches remotely without stale races", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const all: DynamicPageSummary[] = Array.from({ length: 21 }, (_, i) => ({
    id: i + 1,
    name: "Page " + i,
    format: "tsx",
    published: true,
    references: 0,
  }));
  const page = (items: DynamicPageSummary[]) => ({
    ok: true,
    data: { items, total: items.length, page: 1, pageSize: 10 },
  });
  let finishOld: (res: unknown) => void = () => {};
  mocks.query.mockImplementation(({ search }: { search: string }) =>
    search === "old"
      ? new Promise((resolve) => {
          finishOld = resolve;
        })
      : Promise.resolve(page(search ? all.filter((i) => i.name.includes(search)) : all)),
  );
  mocks.summary.mockImplementation(async (id: number) => ({
    ok: true,
    data: all.find((i) => i.id === id),
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  function Controlled() {
    const [value, setValue] = useState(21);
    return <PageSelect value={value} onChange={setValue} pages={all.slice(0, 10)} />;
  }
  const candidates = () => Array.from(host.querySelectorAll<HTMLButtonElement>("[data-candidate]"));
  const debounce = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 180));
    });
  const search = async (value: string) => {
    await act(async () => {
      const input = host.querySelector<HTMLInputElement>("input[data-search]")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  try {
    expect(dynamicCatalogQuery.safeParse({ page: 1, pageSize: 10, search: "" }).success).toBe(true);
    expect(dynamicCatalogQuery.safeParse({ page: 1, pageSize: 12, search: "" }).success).toBe(true);
    await act(async () => root.render(<Controlled />));
    expect(host.querySelector("[data-selected]")?.textContent).toBe("Page 20");
    expect(mocks.summary).toHaveBeenCalledWith(21);
    await act(async () => host.querySelector<HTMLButtonElement>("[data-open]")!.click());
    await debounce();
    expect(mocks.query).toHaveBeenLastCalledWith({ page: 1, pageSize: 10, search: "" }, true);
    expect(candidates()).toHaveLength(10);
    expect(candidates().some((i) => i.textContent === "Page 20")).toBe(false);
    expect(host.querySelector("[data-selected]")?.textContent).toBe("Page 20");
    await search("Page 1");
    await debounce();
    expect(candidates()).toHaveLength(10);
    await search("old");
    await debounce();
    await search("Page 19");
    await debounce();
    expect(mocks.query).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 10, search: "Page 19" },
      true,
    );
    expect(candidates().map((i) => i.textContent)).toEqual(["Page 19"]);
    await act(async () => finishOld(page(all)));
    expect(candidates().map((i) => i.textContent)).toEqual(["Page 19"]);
    await act(async () => candidates()[0].click());
    expect(host.querySelector("[data-selected]")?.textContent).toBe("Page 19");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
