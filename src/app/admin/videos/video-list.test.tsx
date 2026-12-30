// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import { updateContent } from "../home/actions";
import { VideoStatus } from "./video-list";
import { ProductPublicationStatus } from "../products/product-list-actions";
import { publishProduct } from "../actions";
import { reviewProduct } from "../products/publication-review";
vi.mock("../actions", () => ({ publishProduct: vi.fn() }));
vi.mock("../products/publication-review", () => ({ reviewProduct: vi.fn() }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("../home/actions", () => ({ updateContent: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
it.each(["video", "product"])(
  "%s 开关确认后即时响应，等待期间阻止重复提交，拒绝回滚，成功采用服务端状态",
  async (kind) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    }));
    const action = kind === "video" ? "上架视频" : "上架";
    const mutation = kind === "video" ? vi.mocked(updateContent) : vi.mocked(publishProduct);
    vi.mocked(reviewProduct).mockResolvedValue({
      ok: true,
      data: {
        version: "v1",
        name: "测试",
        variants: [{ id: 1, name: "红色", price: "19.00", stocks: 5 }],
      },
    });
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const render = (enabled: boolean) =>
      root.render(
        kind === "product" ? (
          <ProductPublicationStatus id={7} enabled={enabled} canPublish name="测试" />
        ) : (
          <VideoStatus
            video={{
              id: 7,
              title: "测试",
              enabled,
              sortNo: 0,
              description: null,
              coverUrl: "/a",
              videoUrl: "/v",
            }}
          />
        ),
      );
    try {
      await act(async () => render(false));
      const toggle = host.querySelector<HTMLButtonElement>('[role="switch"]')!;
      await act(async () => toggle.click());
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      await act(async () =>
        document.querySelector<HTMLButtonElement>('button[aria-label="取消"]')!.click(),
      );
      expect(mutation).not.toHaveBeenCalled();
      for (const ok of [false, true]) {
        let finish!: (success: boolean) => void;
        if (kind === "video") {
          vi.mocked(updateContent).mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                finish = (success) =>
                  resolve(
                    success
                      ? { ok: true, data: undefined }
                      : { ok: false, error: "没有内容管理权限" },
                  );
              }),
          );
        } else {
          vi.mocked(publishProduct).mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                finish = (success) =>
                  resolve(
                    success
                      ? { ok: true, data: { version: "v2", enabled: true } }
                      : { ok: false, error: "商品状态已变化" },
                  );
              }),
          );
        }
        await act(async () => toggle.click());
        if (kind === "product")
          expect(document.querySelector("[role=dialog]")?.textContent).toContain("红色");
        await act(async () =>
          document.querySelector<HTMLButtonElement>(`button[aria-label="${action}"]`)!.click(),
        );
        await act(async () => toggle.click());
        expect(document.querySelector("[role=dialog]")).toBeNull();
        expect(toggle.getAttribute("aria-busy")).toBe("true");
        expect(toggle.className).not.toContain("ant-switch-loading");
        if (kind === "product") expect(mutation).toHaveBeenLastCalledWith(7, false, "v1");
        expect(toggle.getAttribute("aria-checked")).toBe("true");
        expect(toggle.disabled).toBe(false);
        expect(mutation).toHaveBeenCalledTimes(ok ? 2 : 1);
        await act(async () => {
          if (ok) render(true);
          finish(ok);
        });
        expect(toggle.disabled).toBe(false);
        expect(toggle.getAttribute("aria-checked")).toBe(String(ok));
        expect(
          host.textContent?.includes(kind === "video" ? "视频管理权限" : "商品状态已变化"),
        ).toBe(!ok);
      }
      await act(async () => render(false));
      expect(toggle.getAttribute("aria-checked")).toBe("false");
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);

it.each([false, true])(
  "视频缩略图播放（网格=%s）：共用弹层/播放器，不触发业务修改，关闭后移除播放器并还原焦点",
  async (large) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    }));
    const { VideoPreview } = await import("./video-list");
    const video = {
      id: 7,
      title: "预览测试",
      enabled: false,
      sortNo: 0,
      description: null,
      coverUrl: "",
      videoUrl: "/video.mp4",
    };
    const host = document.body.appendChild(document.createElement("div")),
      root = createRoot(host);
    try {
      await act(async () => root.render(<VideoPreview video={video} large={large} />));
      const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="播放 预览测试"]')!;
      expect(trigger).not.toBeNull();
      expect(trigger.classList.contains("cursor-pointer")).toBe(true);
      expect(document.querySelector("video")).toBeNull();
      vi.mocked(updateContent).mockClear();
      trigger.focus();
      await act(async () => trigger.click());
      const player = document.querySelector("video")!;
      expect(player.getAttribute("src")).toBe("/video.mp4");
      expect(player.controls).toBe(true);
      expect(player.autoplay).toBe(true);
      expect(player.playsInline).toBe(true);
      expect(document.querySelector('[role="status"]')?.textContent).toContain("加载");
      await act(async () => player.dispatchEvent(new Event("error")));
      expect(document.querySelector('[role="alert"]')?.textContent).toContain("视频无法播放");
      await act(async () => document.querySelector<HTMLButtonElement>(".ant-modal-close")!.click());
      await act(async () => await new Promise((resolve) => setTimeout(resolve, 80)));
      expect(document.querySelector("video")).toBeNull();
      expect(document.activeElement).toBe(trigger);
      await act(async () =>
        root.render(<VideoPreview video={{ ...video, videoUrl: "" }} large={large} />),
      );
      await act(async () => trigger.click());
      expect(document.querySelector("video")).toBeNull();
      expect(document.querySelector('[role="alert"]')?.textContent).toContain("视频无法播放");
      expect(updateContent).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);
