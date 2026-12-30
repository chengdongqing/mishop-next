// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import DynamicPreviewViewport, { fitPreviewViewport } from "./dynamic-preview-viewport";

it("fits a real desktop viewport or mobile without changing CSS device dimensions", () => {
  expect(fitPreviewViewport("desktop", 600, 500)).toMatchObject({
    width: 1440,
    height: 1200,
    fittedWidth: 600,
    fittedHeight: 500,
  });
  expect(fitPreviewViewport("mobile", 600, 844)).toMatchObject({
    width: 390,
    height: 844,
    scale: 1,
  });
  expect(fitPreviewViewport("desktop", 2000, 1200)).toMatchObject({
    width: 2000,
    height: 1200,
    scale: 1,
    fittedWidth: 2000,
    fittedHeight: 1200,
  });
});
it("device switching preserves the same sandboxed preview iframe", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const frame = createRef<HTMLIFrameElement>(),
    onLoad = vi.fn();
  const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    width: 600,
    height: 500,
    top: 0,
    left: 0,
    right: 600,
    bottom: 500,
    toJSON: () => ({}),
  });
  try {
    await act(async () =>
      root.render(
        <DynamicPreviewViewport mobile={false} frame={frame} title="Preview" onLoad={onLoad} />,
      ),
    );
    const initial = frame.current;
    expect(initial).not.toBeNull();
    expect(initial?.style.width).toBe("1440px");
    expect(initial?.style.height).toBe("1200px");
    expect(initial?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(initial?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(
      host.querySelector("[data-preview-viewport]")?.getAttribute("data-preview-viewport"),
    ).toBe("desktop");
    await act(async () =>
      root.render(<DynamicPreviewViewport mobile frame={frame} title="Preview" onLoad={onLoad} />),
    );
    expect(frame.current).toBe(initial);
    expect(frame.current?.style.width).toBe("390px");
    expect(frame.current?.style.height).toBe("844px");
  } finally {
    await act(async () => root.unmount());
    rect.mockRestore();
    host.remove();
    vi.unstubAllGlobals();
  }
});
