// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import CategoryFilter from "./category-filter";

vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("real AntD Cascader restores selected path, drills into three levels without navigating prematurely, and submits only the category ID", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const categories = [
    { id: 1, parentId: 0, name: "Root" },
    { id: 2, parentId: 1, name: "Child" },
    { id: 3, parentId: 2, name: "Leaf" },
    { id: 4, parentId: 0, name: "Other" },
  ];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChange = vi.fn();
  const render = (category?: number) =>
    root.render(
      <form>
        <CategoryFilter
          key={category ?? 0}
          categories={categories}
          category={category}
          label="Category"
          placeholder="All categories"
          onChange={onChange}
        />
      </form>,
    );
  const formValue = () => new FormData(host.querySelector("form")!).get("category");
  const item = (label: string) =>
    [...document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item")].find(
      (element) => element.textContent?.trim() === label,
    )!;
  const open = () =>
    act(async () =>
      host
        .querySelector(".ant-select")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
  try {
    await act(async () => render(3));
    expect(host.textContent).toContain("Root / Child / Leaf");
    expect(formValue()).toBe("3");
    expect(host.querySelector(".ant-select-rtl")).not.toBeNull();
    await act(async () => render());
    await open();
    await act(async () => item("Root").click());
    expect(formValue()).toBe("1");
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => item("Child").click());
    expect(formValue()).toBe("2");
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => item("Leaf").click());
    expect(onChange).toHaveBeenCalledExactlyOnceWith(3);
    expect(formValue()).toBe("3");
    await act(async () =>
      host
        .querySelector<HTMLElement>(".ant-select-clear")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    await act(async () => host.querySelector<HTMLElement>(".ant-select-clear")?.click());
    expect(formValue()).toBe("");
    expect(host.textContent).toContain("All categories");
    onChange.mockClear();
    await open();
    await act(async () => item("Root").click());
    expect(onChange).not.toHaveBeenCalled();
    // Clicking outside closes the searchable cascader and commits the parent.
    await act(async () =>
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1);
    expect(formValue()).toBe("1");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
