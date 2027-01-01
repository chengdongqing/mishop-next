// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { ReactNode } from "react";
import type { BoundingRect } from "@pod/types/common";
import type { IArtworkLayer } from "@pod/types/artwork";

const config = vi.hoisted(() => ({
  canvas: false,
  layers: [
    {
      id: 7,
      layer_id: 7,
      type: "image",
      tools: { width: 100, height: 100, left: 10, top: 20, angle: 0 },
      property: {},
    },
  ],
  artwork: { id: 42, width: 200, high: 200 },
}));

vi.mock("@pod/rendering/engines", () => ({
  useRenderer: () => ({
    controls: config.canvas ? "surface" : "overlay",
    sharedFrame: config.canvas ? "raster" : "vector",
  }),
}));
vi.mock("@pod/contexts/front/FormContext", () => ({
  useFormContext: () => ({ artwork: config.artwork, layers: config.layers, formGroups: [] }),
}));
vi.mock("@pod/components/ArtworkMockup/ArtworkMockup", async () => {
  const { memo } = await import("react");
  const Layer = memo(({ layer }: { layer: IArtworkLayer }) => (
    <span data-image-left>{layer.tools.__left ?? layer.tools.left}</span>
  ));
  return {
    ArtworkMockup: ({ layers, controls }: { layers: IArtworkLayer[]; controls?: ReactNode }) => (
      <div data-mode={controls ? "canvas" : "svg"}>
        {layers.map((layer) => (
          <Layer key={layer.id} layer={layer} />
        ))}
        {controls}
      </div>
    ),
  };
});
vi.mock("@pod/components/CampaignMockup/CampaignMockup", () => ({ CampaignMockup: () => null }));
vi.mock("@pod/components/Controls", () => ({
  RectControl: ({ rect, onChange }: { rect: BoundingRect; onChange(rect: BoundingRect): void }) => (
    <button data-move onClick={() => onChange({ ...rect, left: rect.left + 15 })}>
      {rect.left}
    </button>
  ),
}));
vi.mock("ahooks", async (original) => ({
  ...(await original<typeof import("ahooks")>()),
  useSize: () => undefined,
}));
vi.mock("antd", () => ({
  Modal: ({ children, footer }: { children: ReactNode; footer: ReactNode }) => (
    <div>
      {children}
      {footer}
    </div>
  ),
  Row: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Space: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Button: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
    <button onClick={onClick}>{children}</button>
  ),
}));
vi.mock("./useSetupDimensions", () => ({
  useSetupDimensions: () => {},
  useLoadedImage: () => null,
}));
vi.mock("./Toolbar", () => ({ default: () => null }));
vi.mock("@pod/utils/artwork/imageLayerUtils", () => ({
  calculateRelativePosition: () => ({ x: 0, y: 0 }),
}));
import { RepositionModal } from "./RepositionModal";

for (const canvas of [false, true]) {
  it(`refreshes the memoized reposition image and saves the latest rectangle in ${canvas ? "Canvas" : "SVG"} mode`, async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    config.canvas = canvas;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const save = vi.fn();
    try {
      await act(async () =>
        root.render(<RepositionModal open layerId={7} onCancel={() => {}} onChange={save} />),
      );
      expect(host.querySelector("[data-image-left]")?.textContent).toBe("10");
      expect(host.querySelector("[data-mode]")?.getAttribute("data-mode")).toBe(
        canvas ? "canvas" : "svg",
      );
      await act(async () => host.querySelector<HTMLButtonElement>("[data-move]")!.click());
      expect(host.querySelector("[data-move]")?.textContent).toBe("25");
      expect(host.querySelector("[data-image-left]")?.textContent).toBe("25");
      await act(async () =>
        Array.from(host.querySelectorAll("button"))
          .find((btn) => btn.textContent === "Save")!
          .click(),
      );
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ left: 25 }), null);
      expect(config.layers[0].tools.left).toBe(10);
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
}
