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
  expect(host.firstElementChild?.classList.contains("ms-0")).toBe(true);
  expect(host.firstElementChild?.classList.contains("me-auto")).toBe(true);
  expect(host.firstElementChild?.classList.contains("mx-auto")).toBe(false);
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

it("includes all live preview thumbnails and retains original SKU pictures", async () => {
  await act(async () =>
    root.render(
      <ProductGallery
        pictures={["/a.jpg", "/b.jpg"]}
        live={[
          {
            id: "live-1",
            label: "Live 1",
            slide: (
              <svg>
                <use href="#artwork_1" />
              </svg>
            ),
            thumbnail: (
              <svg>
                <use href="#artwork_1" />
              </svg>
            ),
          },
          {
            id: "live-2",
            label: "Live 2",
            slide: (
              <svg>
                <use href="#artwork_2" />
              </svg>
            ),
            thumbnail: (
              <svg>
                <use href="#artwork_2" />
              </svg>
            ),
          },
        ]}
      />,
    ),
  );
  const thumbnails = host.querySelector("[data-live-gallery-thumbnails]")!;
  const controls = thumbnails.querySelectorAll("button");
  expect(controls).toHaveLength(4);
  expect(controls[0].getAttribute("aria-pressed")).toBe("true");
  expect(thumbnails.querySelectorAll("svg use")).toHaveLength(2);
  expect(thumbnails.querySelectorAll("img")).toHaveLength(2);
  await act(async () => controls[1].click());
  expect(controls[1].getAttribute("aria-pressed")).toBe("true");
  await act(async () => controls[3].click());
  expect(controls[3].getAttribute("aria-pressed")).toBe("true");
});

it("replaces the associated original, honors published order and hidden pictures, and keeps unrelated original images", async () => {
  const scene = (id: number, sourceUrl?: string) => ({
    id: "mockup:" + id,
    label: "Scene " + id,
    sourceUrl,
    slide: (
      <svg>
        <use href="#artwork_1" />
      </svg>
    ),
    thumbnail: (
      <svg>
        <use href="#artwork_1" />
      </svg>
    ),
  });
  await act(async () =>
    root.render(
      <ProductGallery
        pictures={["/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg"]}
        live={[scene(1, "/a.jpg"), scene(2), scene(3, "/c.jpg")]}
        hiddenPictures={["/b.jpg"]}
        order={["catalog:/d.jpg", "catalog:/a.jpg", "mockup:2", "mockup:3"]}
      />,
    ),
  );
  const gallery = host.querySelector("[data-live-product-gallery]")!;
  expect(gallery.className).toContain("lg:sticky");
  expect(gallery.firstElementChild?.classList.contains("ms-0")).toBe(true);
  expect(gallery.firstElementChild?.classList.contains("mx-auto")).toBe(false);
  expect(gallery.firstElementChild?.classList.contains("aspect-square")).toBe(true);
  expect(
    gallery.querySelector("[data-live-gallery-thumbnails]")?.classList.contains("justify-start"),
  ).toBe(true);
  const controls = [...gallery.querySelectorAll("[data-live-gallery-thumbnails] button")];
  expect(controls.map((control) => control.getAttribute("aria-label"))).toEqual([
    "查看图片 4",
    "Scene 1",
    "Scene 2",
    "Scene 3",
  ]);
  expect(
    controls.flatMap((c) => [...c.querySelectorAll("img")].map((i) => new URL(i.src).pathname)),
  ).toEqual(["/d.jpg"]);
  expect(gallery.querySelectorAll("[data-live-gallery-thumbnails] svg use")).toHaveLength(3);
  await act(async () => (controls[2] as HTMLButtonElement).click());
  expect(controls[2].getAttribute("aria-pressed")).toBe("true");
});

it("large gallery pagination keeps every image accessible while constraining the shared width", async () => {
  await render(["/one.png"]);
  expect(host.querySelector("[data-gallery-pagination]")).toBeNull();
  await render(
    Array.from({ length: 10 }, (_, i) => "/item-" + i + ".png"),
    2,
  );
  const list = host.querySelector("[data-gallery-pagination]")!;
  expect(list.classList.contains("max-w-[min(320px,calc(100%_-_24px))]")).toBe(true);
  expect(list.classList.contains("mx-auto")).toBe(true);
  const buttons = [...list.querySelectorAll("button")];
  expect(buttons).toHaveLength(10);
  expect(buttons.every((b) => b.classList.contains("w-full") && b.type === "button")).toBe(true);
  expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
  await act(async () => buttons[9].click());
  expect(buttons[9].getAttribute("aria-pressed")).toBe("true");
  expect(buttons[9].getAttribute("aria-label")).toBe("查看图片 10");
});

it("live magnification uses the actual contained dimensions and unmounts on exit or slide change", async () => {
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute("data-live-gallery-surface")
        ? new DOMRect(0, 0, 400, 400)
        : new DOMRect(0, 100, 400, 200);
    });
  try {
    const scene = (id: string) => ({
      id,
      label: id,
      slide: (
        <div data-native-mockup={id} data-mockup-readiness="ready">
          Scene
        </div>
      ),
      thumbnail: <span>{id}</span>,
      magnified: { width: 800, height: 400, content: <canvas data-test-live-raster={id} /> },
    });
    await act(async () =>
      root.render(<ProductGallery pictures={[]} live={[scene("one"), scene("two")]} />),
    );
    const lens = () => host.querySelector<HTMLElement>("[data-live-magnifier]");
    expect(control().style.width).toBe("400px");
    expect(control().style.top).toBe("100px");
    await act(async () => control().click());
    expect(
      lens()?.querySelector("[data-test-live-raster]")?.getAttribute("data-test-live-raster"),
    ).toBe("one");
    expect((lens()?.firstElementChild as HTMLElement).style.width).toBe("1000px");
    const content = lens()?.firstElementChild as HTMLElement;
    expect(content.style.left).toBe("-410px");
    const raster = content.firstElementChild;
    vi.useFakeTimers();
    try {
      act(() =>
        control().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })),
      );
      const dx = parseFloat(lens()!.style.transform.split("(")[1]);
      expect(dx).toBeGreaterThan(0);
      expect(parseFloat(content.style.transform.split("(")[1])).toBe(-dx * 2.5);
      expect(content.style.left).toBe("-410px");
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(content.style.transform).toBe("");
      expect(content.style.left).toBe(`${-410 - dx * 2.5}px`);
      expect(lens()?.firstElementChild?.firstElementChild).toBe(raster);
    } finally {
      vi.useRealTimers();
    }
    await act(async () =>
      control().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    );
    expect(lens()).toBeNull();
    await act(async () => control().click());
    await act(async () =>
      host.querySelectorAll<HTMLButtonElement>("[data-live-gallery-thumbnails] button")[1].click(),
    );
    expect(lens()).toBeNull();
    await act(async () => control().click());
    expect(
      lens()?.querySelector("[data-test-live-raster]")?.getAttribute("data-test-live-raster"),
    ).toBe("two");
  } finally {
    rect.mockRestore();
  }
});
