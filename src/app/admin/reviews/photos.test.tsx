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
  const button = (name: string) =>
    document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const image = () => document.querySelector('[role="dialog"] img')!;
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
    await act(async () => button("查看评价 #4 第 2 张图片，共 2 张").click());
    expect(image().getAttribute("src")).toBe("/b.jpg");
    expect(button("下一张").disabled).toBe(true);
    await act(async () => button("上一张").click());
    expect(image().getAttribute("src")).toBe("/a.jpg");
    await act(async () => {
      image().dispatchEvent(new Event("error"));
    });
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("图片加载失败");
    await act(async () => {
      document
        .querySelector('[role="dialog"]')!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(image().getAttribute("src")).toBe("/b.jpg");
    await act(async () => {
      document
        .querySelector(".ant-modal-wrap")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => button("查看评价 #5 第 1 张图片，共 1 张").click());
    expect(image().getAttribute("src")).toBe("/other.jpg");
    expect(button("上一张").disabled).toBe(true);
    expect(button("下一张").disabled).toBe(true);
    await act(async () => button("关闭预览").click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "隐藏违规评价")!
        .click(),
    );
    expect(host.querySelector("textarea")).not.toBeNull();
    expect(reviewVisibility).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
