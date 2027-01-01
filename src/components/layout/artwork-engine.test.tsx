// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import StorefrontAppearanceController from "./storefront-appearance";
import { ArtworkEngineContext, useCanvasEngine } from "@/contexts/artwork-engine";
const notify = vi.hoisted(() => ({ refresh: async () => {}, enabled: false }));
vi.mock("@/hooks/use-realtime-invalidation", () => ({
  useRealtimeInvalidation: (
    topic: string,
    refresh: () => Promise<void>,
    options: { enabled: boolean },
  ) => {
    expect(topic).toBe("storefront");
    notify.refresh = refresh;
    notify.enabled = options.enabled;
  },
}));
function Consumer() {
  return <span>{useCanvasEngine() ? "canvas" : "svg"}</span>;
}
it.each([true, false])(
  "defaults to Canvas and never follows former engine responses (storefront=%s)",
  async (storefront) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.createElement("div");
    const root = createRoot(host);
    let mode: "on" | "off" = "on";
    const fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ artworkEngine: "svg", appearance: { mode }, serverNow: Date.now() }),
    }));
    vi.stubGlobal("fetch", fetch);
    try {
      await act(async () =>
        root.render(
          <StorefrontAppearanceController
            initial={storefront ? { mode: "off", startsAt: null, endsAt: null } : undefined}
          >
            <Consumer />
            <Consumer />
          </StorefrontAppearanceController>,
        ),
      );
      expect(host.textContent).toBe("canvascanvas");
      expect(notify.enabled).toBe(storefront);
      await act(notify.refresh);
      expect(host.textContent).toBe("canvascanvas");
      expect(fetch).toHaveBeenCalledTimes(storefront ? 1 : 0);
      expect(document.documentElement.hasAttribute("data-storefront-grayscale")).toBe(storefront);
      mode = "off";
      await act(notify.refresh);
      expect(host.textContent).toBe("canvascanvas");
      expect(document.documentElement.hasAttribute("data-storefront-grayscale")).toBe(false);
    } finally {
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
    }
  },
);
it("keeps explicitly scoped SVG access without affecting siblings", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div"),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <>
          <Consumer />
          <ArtworkEngineContext.Provider value="svg">
            <Consumer />
          </ArtworkEngineContext.Provider>
          <Consumer />
        </>,
      ),
    );
    expect(host.textContent).toBe("canvassvgcanvas");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
