// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Pagination from "./index";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));

it("展示真实总数、切换页码与空状态", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Pagination current={1} pageSize={20} totalSize={62} onChange={change} compact showTotal />,
      ),
    );
    expect(host.textContent).toContain("共 62 条");
    expect(host.querySelector('button[aria-current="page"]')?.textContent).toBe("1");
    const four = [...host.querySelectorAll("button")].find((b) => b.textContent === "4")!;
    await act(async () => four.click());
    expect(change).toHaveBeenLastCalledWith(4);
    expect(host.querySelector("input")).toBeNull();
    expect(change).toHaveBeenCalledTimes(1);
    await act(async () =>
      root.render(<Pagination current={1} totalSize={0} onChange={change} compact showTotal />),
    );
    expect(host.querySelector('button[aria-current="page"]')).toBeNull();
    expect(host.querySelector("button[aria-label=下一页]")?.hasAttribute("disabled")).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
