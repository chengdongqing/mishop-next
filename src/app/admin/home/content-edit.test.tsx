// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ContentEdit from "./content-edit";
vi.mock("./actions", () => ({ updateContent: vi.fn() }));
it("内容编辑的勾选项使用单一标签，保存真实布尔值", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const save = vi.fn().mockResolvedValue({ ok: true });
  try {
    await act(async () =>
      root.render(
        <ContentEdit
          kind="category"
          id={1}
          fields={[{ name: "enabled", label: "显示", value: true, type: "check" }]}
          save={save}
        />,
      ),
    );
    await act(async () => host.querySelector("button")!.click());
    const checkbox = document.body.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.closest("label")!.closest("div")!.querySelector("label label")).toBeNull();
    await act(async () => checkbox.click());
    const confirm = document.body.querySelector<HTMLButtonElement>('button[aria-label="保存"]')!;
    await act(async () => confirm.click());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "category", id: 1, enabled: false }),
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("跳转地址各选择器独立聚焦，不被外层标签转移焦点", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ContentEdit
          kind="banner"
          id={1}
          fields={[
            {
              name: "href",
              label: "跳转地址",
              value: "/category/2",
              type: "destination",
              options: [
                { value: "/category/1", label: "家电", parentId: 0 },
                { value: "/category/2", label: "空调", parentId: 1 },
              ],
            },
          ]}
        />,
      ),
    );
    await act(async () => host.querySelector("button")!.click());
    for (const label of ["跳转类别", "商品分类", "最终链接"]) {
      const control = document.body.querySelector(`[aria-label="${label}"]`);
      expect(control).not.toBeNull();
      expect(control?.closest("label")).toBeNull();
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
