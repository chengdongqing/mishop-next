// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import SearchForm from "./search-form";
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/form", () => ({
  default: ({ scroll: _scroll, ...props }: ComponentProps<"form"> & { scroll?: boolean }) => (
    <form {...props} />
  ),
}));
it("未提交的搜索输入也能一键清空，恢复全部商品", async () => {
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
    await act(async () => root.render(<SearchForm filter="all" query="" />));
    const input = host.querySelector<HTMLInputElement>('input[name="q"]')!;
    input.value = "手机";
    const reset = [...host.querySelectorAll("button")].find((b) => b.textContent === "重置")!;
    await act(async () => reset.click());
    expect(input.value).toBe("");
    expect(push).toHaveBeenCalledWith("/admin/products", { scroll: false });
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
