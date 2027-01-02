// @vitest-environment jsdom
import { act, type ReactNode, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import {
  MockupEditorContext,
  useMockupEditorContext,
} from "@pod/contexts/campaign/MockupEditorContext";
import {
  MockupComputedContext,
  useMockupComputedContext,
} from "@pod/contexts/campaign/MockupComputedContext";
import type { ICampaignLayer } from "@pod/types/campaign";
import { fromPodModelLayers } from "../../native-model-adapter";
import CampaignLayer from "../campaign-layer";
import LayerControl from "../layer-control";
import { NativeModelSource } from "../campaign-source";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import LayerOptionsPanel from ".";
import { EditorUndoRedoControls } from "@pod/components/EditorWorkspace/EditorUndoRedoControls";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@/i18n/admin/editor-client", () => ({ useEditorT: () => (key: string) => key }));
vi.mock("@pod/components/EditorButton/EditorButton", () => ({
  EditorButton: ({
    title: _title,
    small: _small,
    ...props
  }: ComponentProps<"button"> & { title?: string; small?: boolean }) => <button {...props} />,
}));
// Geometry-independent controls: actual editor state/provider/options/canvas run;
// simple DOM controls trigger the same onChange and onClick callbacks in jsdom.
vi.mock("antd", () => ({
  Modal: ({
    children,
    onOk,
    onCancel,
    okText,
  }: {
    children: ReactNode;
    onOk: () => void;
    onCancel: () => void;
    okText: string;
  }) => (
    <div>
      {children}
      <button onClick={onOk}>{okText}</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  ),
  ConfigProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
  Segmented: ({
    options,
    onChange,
  }: {
    options: { label: string; value: string }[];
    onChange: (v: string) => void;
  }) => (
    <div>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  ),
  Row: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Space: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Button: ({ children, onClick }: ComponentProps<"button">) => (
    <button onClick={onClick}>{children}</button>
  ),
  Switch: ({
    checked,
    onChange,
    "aria-label": label,
  }: {
    checked?: boolean;
    onChange: (checked: boolean) => void;
    "aria-label": string;
  }) => (
    <button
      role="switch"
      aria-label={label}
      aria-checked={!!checked}
      onClick={() => onChange(!checked)}
    />
  ),
  Slider: ({
    value,
    onChange,
    onChangeComplete,
    "aria-label": label,
  }: {
    value: number;
    onChange: (value: number) => void;
    onChangeComplete: (value: number) => void;
    "aria-label": string;
  }) => (
    <button
      aria-label={label}
      onClick={() => {
        onChange(0.8);
        onChange(0.6);
        onChange(0.42);
        onChangeComplete(0.42);
      }}
    >
      {value}
    </button>
  ),
}));

const source: ICampaignLayer = {
  id: 1,
  title: "Print",
  visible: true,
  type: "print",
  artwork_id: 7,
  url: "/sample.svg",
  rect: { top: 0, left: 0, width: 100, height: 80, angle: 0 },
};
const observed: { layer?: ICampaignLayer } = {};
function Harness() {
  const { value: context, history, canUndo, canRedo } = useMockupEditorContext();
  const { currentLayer } = useMockupComputedContext();
  observed.layer = currentLayer ?? undefined;
  return (
    <>
      <EditorUndoRedoControls
        canUndo={canUndo}
        canRedo={canRedo}
        undo={history.undo}
        redo={history.redo}
      />
      <input aria-label="native input" />
      <button
        aria-label="delete"
        onClick={() =>
          history.edit(() => {
            context.layers = context.layers.filter((layer) => layer.id !== context.currentLayerId);
            context.currentLayerId = null;
          })
        }
      >
        Delete
      </button>
      <button
        aria-label="select"
        onClick={() => {
          context.currentLayerId = 1;
        }}
      >
        Select
      </button>
      {currentLayer && (
        <>
          <NativeModelSource
            value={{
              artworks: [
                { id: 7, name: "Print", width: 100, high: 80, preview_image: "/sample.svg" },
              ],
              image: { image_url: "" },
              imageSize: { width: 800, height: 800 },
            }}
          >
            <LayerOptionsPanel />
            <LayerControl layer={currentLayer} zoom={1} />
            <CampaignLayer
              layer={currentLayer}
              cachedMask={null}
              cachedPerspective={null}
              cachedRect={null}
              zIndex={1}
            />
          </NativeModelSource>
        </>
      )}
    </>
  );
}

it("updates the same selected layer, reflects opacity on canvas, preserves mask and perspective geometry", async () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const click = async (label: string) => {
    const el = [...host.querySelectorAll("button")].find(
      (b) => b.getAttribute("aria-label") === label || b.textContent === label,
    );
    expect(el, label).toBeTruthy();
    await act(async () => el!.click());
  };
  try {
    await act(async () =>
      root.render(
        <MockupEditorContext layers={[source]} sourceArtworks={[]}>
          <MockupComputedContext>
            <Harness />
          </MockupComputedContext>
        </MockupEditorContext>,
      ),
    );
    await click("select");
    await click("binding.opacity");
    expect(host.querySelector<HTMLElement>('[data-id="1"]')?.style.opacity).toBe("0.42");
    await click("撤销");
    expect(host.querySelector<HTMLElement>('[data-id="1"]')?.style.opacity).toBe("1");
    expect(host.querySelector<HTMLButtonElement>('[aria-label="撤销"]')?.disabled).toBe(true);
    // Native input undo must not change the canvas or consume the keyboard event.
    const input = host.querySelector<HTMLInputElement>("input")!;
    input.focus();
    const nativeUndo = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: "z",
    });
    await act(() => input.dispatchEvent(nativeUndo));
    expect(nativeUndo.defaultPrevented).toBe(false);
    expect(observed.layer?.opacity).toBe(1);
    input.blur();
    const redo = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: "y",
    });
    await act(() => document.dispatchEvent(redo));
    expect(redo.defaultPrevented).toBe(true);
    expect(host.querySelector<HTMLElement>('[data-id="1"]')?.style.opacity).toBe("0.42");
    expect(host.querySelector('[aria-label="binding.enableMask"]')).toBeNull();
    await click("binding.perspective");
    await click("binding.editPerspective");
    expect(host.textContent).toContain("binding.perspectiveMode");
    await act(async () => {
      observed.layer!.perspective_transform!.tr.x = 90;
    });
    await click("binding.finishEdit");
    await click("binding.perspective");
    await click("binding.perspective");
    expect(observed.layer?.perspective_transform?.tr.x).toBe(90);
    await click("binding.curveWrap");
    expect(observed.layer?.perspective_transform?.curvature).toBe(65);
    expect(fromPodModelLayers([observed.layer!])[0].perspective?.curvature).toBe(65);
    expect(host.textContent).not.toContain("binding.editCurve");
    await click("binding.editPerspective");
    expect(host.textContent).toContain("binding.curveHandlesNote");
    await click("binding.finishEdit");
    await click("撤销");
    expect(observed.layer?.perspective_transform?.curvature).toBeUndefined();
    await click("重做");
    expect(observed.layer?.perspective_transform?.curvature).toBe(65);
    await click("binding.curveWrap");
    expect(observed.layer?.perspective_transform?.curvature).toBe(0);
    expect(fromPodModelLayers([observed.layer!])[0]).toMatchObject({
      opacity: 0.42,
      perspective: { tr: { x: 90 } },
    });
    await click("binding.editSample");
    await click("binding.sampleEditRange");
    expect(observed.layer?.sample_editing?.mask.width).toBe(100);
    const corner = host.querySelector<HTMLElement>('[data-editor-mask-resize="br"]')!;
    expect(corner).toBeTruthy();
    await act(async () => {
      corner.dispatchEvent(
        new MouseEvent("mousedown", { clientX: 100, clientY: 80, bubbles: true, button: 0 }),
      );
      document.dispatchEvent(
        new MouseEvent("mousemove", { clientX: 50, clientY: 80, bubbles: true, buttons: 1 }),
      );
      document.dispatchEvent(
        new MouseEvent("mouseup", { clientX: 50, clientY: 80, bubbles: true, button: 0 }),
      );
    });
    expect(observed.layer?.sample_editing?.mask.width).toBeCloseTo(50);
    expect(observed.layer?.rect.width).toBe(100);
    await click("binding.finishEdit");
    expect(observed.layer?.sample_region).toBe("left");
    expect(observed.layer?.rect.width).toBeCloseTo(50);
    expect(fromPodModelLayers([observed.layer!])[0].sampleRegion).toBe("left");
    await click("binding.sampleEditRange");
    await act(async () => {
      const d = observed.layer!.sample_editing!;
      d.mask = { left: d.rect.width / 2, top: 0, width: d.rect.width / 2, height: d.rect.height };
    });
    await click("binding.finishEdit");
    expect(observed.layer?.sample_region).toBe("right");
    await click("撤销");
    expect(observed.layer?.sample_region).toBe("left");
    await click("binding.editSample"); // disabling sampling restores complete design
    expect(observed.layer?.sample_region).toBeUndefined();
    expect(observed.layer?.rect.width).toBeCloseTo(100);
    await click("delete");
    expect(host.querySelector('[data-id="1"]')).toBeNull();
    await click("撤销");
    expect(observed.layer?.id).toBe(1);
    expect(host.querySelector('[data-id="1"]')).not.toBeNull();
    await click("重做");
    expect(host.querySelector('[data-id="1"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps curve and perspective corners in sync during real resize gestures with perspective off and on", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const original: ICampaignLayer = {
    ...source,
    mask_enabled: true,
    mask_position: { left: 10, top: 5, width: 70, height: 50 },
    perspective_enabled: true,
    perspective_transform: {
      tl: { x: 4, y: 2 },
      tr: { x: 98, y: 0 },
      bl: { x: 0, y: 80 },
      br: { x: 100, y: 75 },
      curvature: 85,
    },
  };
  const click = async (label: string) => {
    const btn = [...host.querySelectorAll("button")].find(
      (b) => b.getAttribute("aria-label") === label || b.textContent === label,
    );
    expect(btn, label).toBeTruthy();
    await act(async () => btn!.click());
  };
  const resize = async (dx: number, dy: number) => {
    const handle = host.querySelector<HTMLElement>('[data-editor-resize="se"]');
    expect(handle).not.toBeNull();
    await act(async () =>
      handle!.dispatchEvent(
        new MouseEvent("mousedown", { clientX: 100, clientY: 80, bubbles: true, button: 0 }),
      ),
    );
    await act(async () =>
      document.dispatchEvent(
        new MouseEvent("mousemove", {
          clientX: 100 + dx,
          clientY: 80 + dy,
          bubbles: true,
          buttons: 1,
        }),
      ),
    );
    const cache = useCachedLayerStore.getState();
    expect(cache.cachedRect?.width).toBeGreaterThan(observed.layer!.rect.width);
    expect(cache.cachedPerspective?.curvature).toBe(85);
    const ratio = cache.cachedRect!.width / observed.layer!.rect.width;
    expect(cache.cachedPerspective!.tl.x).toBeCloseTo(
      observed.layer!.perspective_transform!.tl.x * ratio,
    );
    await act(async () =>
      document.dispatchEvent(
        new MouseEvent("mouseup", {
          clientX: 100 + dx,
          clientY: 80 + dy,
          bubbles: true,
          button: 0,
        }),
      ),
    );
  };
  try {
    await act(async () =>
      root.render(
        <MockupEditorContext layers={[original]} sourceArtworks={[]}>
          <MockupComputedContext>
            <Harness />
          </MockupComputedContext>
        </MockupEditorContext>,
      ),
    );
    await click("select");
    await click("binding.perspective"); // switch off
    await resize(100, 80);
    let layer = observed.layer!;
    let ratio = layer.rect.width / original.rect.width;
    expect(ratio).toBeCloseTo(2);
    expect(layer.perspective_transform?.tr.x).toBeCloseTo(98 * ratio);
    expect(layer.mask_position?.width).toBeCloseTo(70 * ratio);
    await click("binding.perspective"); // no jump back to old corners
    expect(observed.layer?.perspective_transform?.tr.x).toBeCloseTo(98 * ratio);
    await resize(100, 80); // enabled too
    layer = observed.layer!;
    ratio = layer.rect.width / original.rect.width;
    expect(ratio).toBeCloseTo(3);
    expect(layer.perspective_transform?.tr.x).toBeCloseTo(98 * ratio);
    expect(layer.perspective_transform?.curvature).toBe(85);
    expect(layer.mask_position?.width).toBeCloseTo(70 * ratio);
    expect(fromPodModelLayers([layer])[0].perspective?.tr.x).toBeCloseTo(98 * ratio);
    await click("撤销");
    expect(observed.layer?.rect.width).toBeCloseTo(200);
    expect(observed.layer?.perspective_transform?.tr.x).toBeCloseTo(196);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
