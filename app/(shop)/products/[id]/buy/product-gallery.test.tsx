// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi, beforeEach, afterEach } from "vite-plus/test";
import { containedImage, zoomAt } from "./gallery-zoom";
import ProductGallery from "./product-gallery";

vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));

vi.mock("@/contexts/product-context", () => ({
  useProduct: () => ({ product: { name: "测试手机" } }),
}));

it("横图、竖图和超宽图按真实内容区域取样，边缘与中心采样均对准指针", () => {
  expect(containedImage(0, 100)).toBeNull();
  expect(containedImage(1200, 600)).toEqual({ left: 0, top: 140, width: 560, height: 280 });
  expect(containedImage(600, 1200)).toEqual({ left: 140, top: 0, width: 280, height: 560 });
  for (const [width, height] of [
    [1, 1],
    [2, 1],
    [1, 2],
    [20, 1],
    [1, 20],
  ]) {
    const area = containedImage(width, height)!;
    for (const x of [-1, 279, 280, 560])
      for (const y of [-1, 280, 561]) {
        const lens = zoomAt(area, x, y);
        const cx = Math.max(area.left, Math.min(area.left + area.width, x));
        const cy = Math.max(area.top, Math.min(area.top + area.height, y));
        expect(lens.width).toBe(lens.height);
        expect(lens.left + lens.width / 2).toBeCloseTo(cx);
        expect(lens.top + lens.height / 2).toBeCloseTo(cy);
        const [bx, by] = lens.backgroundPosition.split(" ").map(parseFloat);
        expect(bx + (cx - area.left) * 2.5).toBeCloseTo(lens.width / 2);
        expect(by + (cy - area.top) * 2.5).toBeCloseTo(lens.height / 2);
      }
  }
});
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render(pictures: string[], sku = 1) {
  await act(async () => root.render(<ProductGallery key={sku} pictures={pictures} />));
  for (const img of host.querySelectorAll("img")) {
    Object.defineProperties(img, { naturalWidth: { value: 1200 }, naturalHeight: { value: 600 } });
    await act(async () => {
      img.dispatchEvent(new Event("load"));
    });
  }
}
const control = () =>
  host.querySelector<HTMLButtonElement>('button[aria-pressed][aria-label^="放大"]')!;
const lensElement = () => host.querySelector<HTMLElement>('span[style*="background-image"]');
function point(x: number, y: number, pointerType = "mouse", type = "pointermove") {
  const el = control();
  el.getBoundingClientRect = () => new DOMRect(10, 150, 560, 280);
  act(() => {
    el.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), {
        pointerType,
      }),
    );
  });
}
it("直连原图，鼠标与留白、离开、触摸、切换规格和破图恢复", async () => {
  await render(["/a.jpg"]);
  expect(new URL(host.querySelector("img")!.src).pathname).toBe("/a.jpg");
  point(10, 150, "touch");
  expect(lensElement()).toBeNull();
  point(10, 150, "mouse", "pointerover");
  expect(control().getAttribute("aria-pressed")).toBe("true");
  expect(lensElement()?.classList.contains("rounded-full")).toBe(true);
  expect(host.querySelectorAll("span[aria-hidden=true]")).toHaveLength(1);
  expect(lensElement()?.style.backgroundPosition).toBe("90px 90px");
  point(570, 430);
  expect(lensElement()?.style.backgroundPosition).toBe("-1310px -610px");
  point(20, 140);
  expect(lensElement()).toBeNull();
  point(40, 180);
  point(40, 180, "mouse", "pointerout");
  expect(lensElement()).toBeNull();
  point(40, 180);
  await render(["/b.jpg"], 2);
  expect(lensElement()).toBeNull();
  act(() => {
    host.querySelector("img")!.dispatchEvent(new Event("error"));
  });
  expect(host.textContent).toContain("图片暂不可用");
  expect(control()).toBeNull();
});
it("键盘切换、方向键平移和退出，多图轮播不残留上一张的放大状态", async () => {
  await render(["/a.jpg", "/b.jpg"]);
  const next = host.querySelector<HTMLButtonElement>('button[aria-label="下一页"]')!;
  expect(next.querySelector("svg")).not.toBeNull();
  expect(next.style.background).toBe("");
  expect(host.querySelector('button[aria-label="查看图片 1"]')?.getAttribute("aria-pressed")).toBe(
    "true",
  );
  const key = (key: string) =>
    act(() => {
      control().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });
  act(() => control().click());
  expect(lensElement()?.style.backgroundImage).toContain("/a.jpg");
  const start = lensElement()?.style.backgroundPosition;
  key("ArrowRight");
  expect(lensElement()?.style.backgroundPosition).not.toBe(start);
  key("Escape");
  expect(lensElement()).toBeNull();
  point(200, 220);
  act(() => host.querySelector<HTMLButtonElement>('button[aria-label="下一页"]')!.click());
  expect(lensElement()).toBeNull();
  point(200, 220);
  expect(lensElement()?.style.backgroundImage).toContain("/b.jpg");
  act(() => host.querySelector<HTMLButtonElement>('button[aria-label="上一页"]')!.click());
  expect(lensElement()).toBeNull();
});
