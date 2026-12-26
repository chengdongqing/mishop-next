// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import previewImages, { ImagePreview } from "./index";

const { downloadImage } = vi.hoisted(() => ({ downloadImage: vi.fn(async (_src: string) => {}) }));
vi.mock("@/lib/utils", async (original) => ({
  ...(await original<typeof import("@/lib/utils")>()),
  downloadImage,
}));

it("review image viewer switches images, preserves zoom controls and cleans dialog state", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const proto = HTMLDialogElement.prototype;
  const originalShow = proto.showModal;
  const originalClose = proto.close;
  proto.showModal = function () {
    this.setAttribute("open", "");
  };
  proto.close = function () {
    this.removeAttribute("open");
  };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const close = vi.fn();
  const initialOverflow = document.body.style.overflow;
  try {
    await act(async () =>
      root.render(<ImagePreview urls={["/a.png", "/b.png"]} onClose={close} />),
    );
    await act(async () => vi.advanceTimersByTime(1));
    const first = host.querySelector<HTMLButtonElement>('button[aria-label="上一张"]')!;
    const next = host.querySelector<HTMLButtonElement>('button[aria-label="下一张"]')!;
    expect(first.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(host.querySelector("img")?.getAttribute("src")).toBe("/a.png");
    const toolbar = host.querySelector('[role="toolbar"]')!;
    expect(toolbar.className).toContain("rounded-full");
    expect(toolbar.querySelectorAll("button")).toHaveLength(6);
    const rotateLeft = toolbar.querySelector('button[title="向左旋转"] svg')!;
    const rotateRight = toolbar.querySelector('button[title="向右旋转"] svg')!;
    expect(rotateLeft.querySelector("rect")).not.toBeNull();
    expect(rotateRight.querySelector("rect")).not.toBeNull();
    expect(rotateLeft.querySelector("g")?.getAttribute("transform")).toContain("scale(-1 1)");
    expect(rotateRight.querySelector("g")?.getAttribute("transform")).toBeNull();
    for (const icon of toolbar.querySelectorAll("button svg")) {
      expect(icon.getAttribute("stroke-width")).toBe("1.5");
      expect(icon.getAttribute("class")).toBe("size-5");
    }
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[title="放大图片"]')!.click(),
    );
    expect(host.querySelector("img")?.style.transform).toContain("scale(1.3)");
    await act(async () => next.click());
    expect(host.querySelector("img")?.getAttribute("src")).toBe("/b.png");
    expect(host.querySelector("img")?.style.transform).toContain("scale(1)");
    expect(next.disabled).toBe(true);
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="关闭预览"]')!.click(),
    );
    await act(async () => vi.advanceTimersByTime(500));
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    expect(document.body.style.overflow).toBe(initialOverflow);
    host.remove();
    proto.showModal = originalShow;
    proto.close = originalClose;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("imperative native preview leaves other popup mounts intact and downloads only the original authorized preview URL", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const proto = HTMLDialogElement.prototype;
  const originalShow = proto.showModal;
  const originalClose = proto.close;
  proto.showModal = function () {
    this.setAttribute("open", "");
  };
  proto.close = function () {
    this.removeAttribute("open");
  };
  const popup = document.body.appendChild(document.createElement("div"));
  popup.id = "popup";
  const existing = popup.appendChild(document.createElement("span"));
  const before = document.body.style.overflow;
  const src = "/api/customization/effect-previews/cart/12";
  try {
    await act(async () => previewImages([src]));
    await act(async () => vi.advanceTimersByTime(1));
    const viewer = document.body.querySelector("dialog[open]")!;
    expect(viewer).not.toBeNull();
    expect(viewer.className).toContain("bg-black/90");
    expect(viewer.querySelector("img")?.getAttribute("src")).toBe(src);
    expect(popup.firstChild).toBe(existing);
    const action = [...viewer.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
      ["下载", "Download", "下載", "تنزيل"].includes(button.title),
    );
    expect(action).toBeDefined();
    await act(async () => action?.click());
    expect(downloadImage).toHaveBeenCalledWith(src);
    await act(async () =>
      viewer.querySelector<HTMLButtonElement>('button[aria-label="关闭预览"]')?.click(),
    );
    await act(async () => vi.advanceTimersByTime(500));
    expect(document.body.querySelector("dialog")).toBeNull();
    expect(popup.firstChild).toBe(existing);
    expect(document.body.style.overflow).toBe(before);
  } finally {
    popup.remove();
    proto.showModal = originalShow;
    proto.close = originalClose;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
