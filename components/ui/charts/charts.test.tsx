// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ColumnChart, DonutChart, HorizontalBarChart, LineChart, StackedChart } from "./index";
const data = [
  { key: "a", label: "商品 A", value: 6, detail: "详细信息" },
  { key: "b", label: "商品 B", value: 4 },
];
for (const Chart of [ColumnChart, DonutChart, HorizontalBarChart, LineChart, StackedChart]) {
  it(Chart.name + "：点击锁定、再次点击释放、键盘 Escape 退出", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    try {
      await act(async () => root.render(<Chart title="测试图表" data={data} />));
      const button = host.querySelector<HTMLButtonElement>('button[aria-label^="商品 A"]')!;
      const readout = host.querySelector('[aria-live="polite"]')!;
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => button.focus());
      await act(async () => button.click());
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(readout.textContent).toContain("详细信息");
      await act(async () => button.click());
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => button.blur());
      await act(async () => button.focus());
      expect(readout.textContent).toContain("商品 A");
      await act(async () =>
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
      );
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => root.render(<Chart title="测试图表" data={[]} />));
      expect(host.querySelector("button")).toBeNull();
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
}

it("鼠标提示跟随位置，点击锁定后不随指针移动", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<HorizontalBarChart title="跟随提示" data={data} />));
    const button = host.querySelector<HTMLButtonElement>('button[aria-label^="商品 A"]')!;
    const readout = host.querySelector<HTMLDivElement>('[aria-live="polite"]')!;
    const move = (x: number, y: number) =>
      button.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }),
      );
    await act(async () => move(100, 150));
    expect(readout.style.left).toBe("100px");
    expect(readout.style.top).toBe("150px");
    await act(async () => move(200, 260));
    expect(readout.style.left).toBe("200px");
    expect(readout.style.top).toBe("260px");
    await act(async () =>
      button.dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1, clientX: 230, clientY: 270 }),
      ),
    );
    await act(async () => move(350, 360));
    expect(readout.style.left).toBe("230px");
    expect(readout.style.top).toBe("270px");
    await act(async () => button.click());
    expect(readout.textContent).toBe("");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
