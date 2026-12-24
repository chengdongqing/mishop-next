// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ModerateReview } from "./controls";
import PreviewThumbnails from "../preview-thumbnails";
import { reviewVisibility } from "./actions";
vi.mock("./actions", () => ({ reviewVisibility: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
it("评价图片按点击位置打开，切换不跨评价，破图可退出且审核操作独立", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const button = (name: string) =>
    host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const image = () => host.querySelector("dialog img")!;
  const finish = () =>
    act(() => {
      vi.advanceTimersByTime(550);
    });
  try {
    await act(async () =>
      root.render(
        <>
          <PreviewThumbnails label="评价 #4" urls={["/a.jpg", "/b.jpg"]} />
          <PreviewThumbnails label="评价 #5" urls={["/other.jpg"]} />
          <ModerateReview id={4} visible />
        </>,
      ),
    );
    act(() => button("查看评价 #4 第 2 张图片，共 2 张").click());
    expect(image().getAttribute("src")).toBe("/b.jpg");
    expect(button("下一张").disabled).toBe(true);
    act(() => button("上一张").click());
    expect(image().getAttribute("src")).toBe("/a.jpg");
    act(() => {
      image().dispatchEvent(new Event("error"));
    });
    expect(host.querySelector("dialog")?.textContent).toContain("图片加载失败");
    act(() => {
      host
        .querySelector("dialog")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(image().getAttribute("src")).toBe("/b.jpg");
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    finish();
    expect(host.querySelector("dialog")).toBeNull();
    act(() => button("查看评价 #5 第 1 张图片，共 1 张").click());
    expect(image().getAttribute("src")).toBe("/other.jpg");
    expect(button("上一张").disabled).toBe(true);
    expect(button("下一张").disabled).toBe(true);
    act(() => button("关闭预览").click());
    finish();
    expect(host.querySelector("dialog")).toBeNull();
    act(() =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "隐藏违规评价")!
        .click(),
    );
    expect(host.querySelector("textarea")).not.toBeNull();
    expect(reviewVisibility).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
