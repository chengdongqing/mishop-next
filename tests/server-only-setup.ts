import { vi } from "vite-plus/test";
// Node integration tests import server repositories outside Next's RSC runtime.
// Preserve the Next compiler's server-only enforcement in every real build.
vi.mock("server-only", () => ({}));

// jsdom has no layout engine. AntD v6 observes the size of its controls.
if (typeof window !== "undefined" && typeof ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
