// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import StorefrontAppearanceController from "./storefront-appearance";
import { useCanvasEngine } from "@/contexts/artwork-engine";

const notify = vi.hoisted(() => ({ refresh: async () => {} }));
vi.mock("@/hooks/use-realtime-invalidation", () => ({
  useRealtimeInvalidation: (topic: string, refresh: () => Promise<void>) => {
    expect(topic).toBe("storefront");
    notify.refresh = refresh;
  },
}));
function Consumer() {
  return <span>{useCanvasEngine() ? "canvas" : "svg"}</span>;
}
it.each([true, false])(
  "updates existing clients and ignores invalid values, storefront=%s",
  async (storefront) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.createElement("div");
    const root = createRoot(host);
    let engine = "canvas";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          artworkEngine: engine,
          appearance: { mode: "off" },
          serverNow: Date.now(),
        }),
      })),
    );
    try {
      await act(async () =>
        root.render(
          <StorefrontAppearanceController
            initialEngine="svg"
            initial={storefront ? { mode: "off", startsAt: null, endsAt: null } : undefined}
          >
            <Consumer />
            <Consumer />
          </StorefrontAppearanceController>,
        ),
      );
      expect(host.textContent).toBe("svgsvg");
      await act(notify.refresh);
      expect(host.textContent).toBe("canvascanvas");
      engine = "unknown";
      await act(notify.refresh);
      expect(host.textContent).toBe("canvascanvas");
      engine = "svg";
      await act(notify.refresh);
      expect(host.textContent).toBe("svgsvg");
    } finally {
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
    }
  },
);
