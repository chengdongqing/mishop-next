// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { useInitialZoom } from "./useInitialZoom";
const context = vi.hoisted(() => ({ zoom: 1 }));
vi.mock("@pod/contexts/campaign/MockupEditorContext", () => ({
  useMockupEditorContext: () => ({ value: context }),
}));
function Probe({ height }: { height: number }) {
  useInitialZoom({ width: 1200, height }, { width: 800, height: 800 });
  return null;
}
it("uses the final fit measurement and does not override user zoom", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.createElement("div"),
    root = createRoot(host);
  try {
    await act(async () => root.render(<Probe height={660} />));
    expect(context.zoom).toBeCloseTo(0.66);
    await act(async () => root.render(<Probe height={710} />));
    expect(context.zoom).toBeCloseTo(0.71);
    context.zoom = 1.4;
    await act(async () => root.render(<Probe height={730} />));
    expect(context.zoom).toBe(1.4);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
