// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import VideoCard from "./video-card";

const locale = vi.hoisted(() => ({ value: "ar" }));
vi.mock("next-intl", () => ({ useLocale: () => locale.value }));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const video = {
  id: 1,
  title: "Video title",
  description: "Description",
  coverUrl: "/cover.jpg",
  videoUrl: "/video.mp4",
};

it("both compact and large cards share a localized playback trigger, native controls, and cleanup", async () => {
  const store = document.body.appendChild(document.createElement("div"));
  store.className = "storefront";
  const host = store.appendChild(document.createElement("ul"));
  const root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const wait = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 50)));
  document.documentElement.lang = "ar";
  document.documentElement.dir = "rtl";
  try {
    await act(async () =>
      root.render(
        <>
          <VideoCard video={video} />
          <VideoCard video={{ ...video, id: 2 }} large />
        </>,
      ),
    );
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons.length).toBe(2);
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "تشغيل Video title",
      "تشغيل Video title",
    ]);
    expect(host.querySelector("video")).toBeNull();
    for (const b of buttons) {
      b.focus();
      await act(async () => b.click());
      const dialog = store.querySelector('[role="dialog"]')!;
      const player = dialog.querySelector("video")!;
      expect(player.getAttribute("src")).toBe("/video.mp4");
      expect(player.controls).toBe(true);
      expect(player.playsInline).toBe(true);
      expect(player.autoplay).toBe(true);
      expect(dialog.classList.contains("ant-modal")).toBe(true);
      await act(async () => store.querySelector<HTMLButtonElement>(".ant-modal-close")!.click());
      await wait();
      expect(store.querySelector("video")).toBeNull();
      expect(store.querySelector('[role="dialog"]')).toBeNull();
    }
    await act(async () => buttons[0].click());
    await act(async () => store.querySelector("video")!.dispatchEvent(new Event("error")));
    expect(store.querySelector('[role="alert"]')?.textContent).toBe(
      createShopT("ar")("shopHome.videoUnavailable"),
    );
    await act(async () => root.unmount());
    expect(store.querySelector('[role="dialog"]')).toBeNull();
  } finally {
    store.remove();

    document.documentElement.lang = "zh-CN";
    document.documentElement.dir = "ltr";
    vi.unstubAllGlobals();
  }
});
