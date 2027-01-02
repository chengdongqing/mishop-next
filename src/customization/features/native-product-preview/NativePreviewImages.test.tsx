// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import NativePreviewImages from "./NativePreviewImages";
import { nativePurchaseButtonProps } from "./purchase-action-style";

const scenes = [
  { id: 1, name: "Front", width: 800, height: 400 },
  { id: 2, name: "Back", width: 400, height: 800 },
];

it("keeps each proportional image skeleton until its own result, then clears pending slots after an error", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"),
    root = createRoot(host);
  try {
    const render = async (
      busy: boolean,
      exports: { id: number; name: string; url: string }[] = [],
    ) =>
      act(() =>
        root.render(
          <NativePreviewImages
            scenes={scenes}
            exports={exports}
            busy={busy}
            loadingLabel="Generating preview"
            errorLabel="Image unavailable"
          />,
        ),
      );
    await render(true);
    expect(
      [...host.querySelectorAll<HTMLElement>("[data-native-preview-image-slot]")].map(
        (el) => el.style.aspectRatio,
      ),
    ).toEqual(["2 / 1", "0.5 / 1"]);
    expect(host.querySelectorAll("[data-preview-canvas-skeleton]")).toHaveLength(2);
    expect(host.querySelectorAll("[data-preview-loading-shimmer]")).toHaveLength(2);
    expect(host.querySelector("[data-preview-canvas-skeleton] svg")).toBeNull();
    const first = { id: 1, name: "Front", url: "blob:test-front" };
    await render(true, [first]);
    expect(host.querySelector("img")?.getAttribute("src")).toBe("blob:test-front");
    expect(host.querySelectorAll("[data-native-preview-image-skeleton]")).toHaveLength(2);
    expect(host.querySelector("img")?.className).toContain("opacity-0");
    await act(async () => host.querySelector("img")!.dispatchEvent(new Event("load")));
    expect(host.querySelector("img")?.className).toContain("opacity-100");
    expect(host.querySelectorAll("[data-native-preview-image-skeleton]")).toHaveLength(1);
    expect(host.querySelector("figcaption")).toBeNull();
    await render(false, [first]);
    expect(host.querySelector("[aria-busy]")?.getAttribute("aria-busy")).toBe("false");
    expect(host.querySelectorAll("[data-native-preview-image-skeleton]")).toHaveLength(0);
    expect(host.querySelectorAll("img")).toHaveLength(1);
    await render(false, [first, { id: 2, name: "Back", url: "blob:test-back" }]);
    const back = host.querySelector<HTMLImageElement>('img[alt="Back"]')!;
    await act(async () => back.dispatchEvent(new Event("error")));
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Image unavailable");
    expect(host.querySelectorAll("[data-native-preview-image-slot]")).toHaveLength(2);
    expect(nativePurchaseButtonProps.storefrontStyle).toBe(true);
    expect(nativePurchaseButtonProps.className).toContain("!h-[54px]");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("shares the full proportional preview slot and reveals the admin action only after decoding", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"),
    root = createRoot(host);
  try {
    await act(() =>
      root.render(
        <NativePreviewImages
          scenes={scenes.slice(0, 1)}
          exports={[{ id: 1, name: "Front", url: "blob:preview" }]}
          busy={false}
          loadingLabel="Loading"
          errorLabel="Failed"
          renderAction={(item) => (
            <a href={item.url} download="preview.png">
              Download
            </a>
          )}
        />,
      ),
    );
    const slot = host.querySelector<HTMLElement>("[data-native-preview-image-slot]")!;
    expect(slot.style.aspectRatio).toBe("2 / 1");
    expect(slot.className).toContain("w-full");
    expect(slot.querySelector("a")).toBeNull();
    await act(async () => slot.querySelector("img")!.dispatchEvent(new Event("load")));
    expect(slot.querySelector("a")?.getAttribute("download")).toBe("preview.png");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
