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
it("搜索和筛选保留原生表单语义，不再显示重置按钮", async () => {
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
      root.render(<SearchForm filter="published" query="手机" sort="price" direction="asc" />),
    );
    const data = new FormData(host.querySelector("form")!);
    expect(data.get("q")).toBe("手机");
    expect(data.get("filter")).toBe("published");
    expect(data.get("sort")).toBe("price");
    expect(data.get("dir")).toBe("asc");
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "重置")).toBe(false);
    expect(push).not.toHaveBeenCalled();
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
