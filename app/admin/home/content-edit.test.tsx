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
