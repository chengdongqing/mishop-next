// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import GalleryThumbnail from "./gallery-thumbnail";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
it("raw product candidate has its own remove-image action, distinct from same-name configured model", async () => {
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const common = {
    url: "/same.png",
    name: "same.png",
    skuId: 66,
    isActive: true,
    disabled: false,
    onSelect: vi.fn(),
    onOpenEditor: vi.fn(),
  };
  const rawRemove = vi.fn(),
    modelRemove = vi.fn();
  try {
    await act(async () =>
      root.render(
        <>
          <GalleryThumbnail
            {...common}
            id="catalog:/same.png"
            onRemove={rawRemove}
            catalogCandidate
          />
          <GalleryThumbnail {...common} id="mockup:1" onRemove={modelRemove} />
        </>,
      ),
    );
    expect(host.querySelector('button[aria-label="移除图片 same.png"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="移除模型 same.png"]')).not.toBeNull();
    expect(rawRemove).not.toHaveBeenCalled();
    expect(modelRemove).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
