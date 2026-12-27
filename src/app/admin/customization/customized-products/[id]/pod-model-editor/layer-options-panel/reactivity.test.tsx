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
  ConfigProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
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
          <LayerOptionsPanel />
          <CampaignLayer
            layer={currentLayer}
            cachedMask={null}
            cachedPerspective={null}
            cachedRect={null}
            zIndex={1}
          />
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
    await click("binding.enableMask");
    expect(
      host.querySelector('[aria-label="binding.enableMask"]')?.getAttribute("aria-checked"),
    ).toBe("true");
    await click("binding.editMask");
    expect(host.textContent).toContain("binding.maskMode");
    await act(async () => {
      observed.layer!.mask_position!.width = 60;
    });
    await click("binding.finishEdit");
    await click("binding.enableMask");
    await click("binding.enableMask");
    expect(observed.layer?.mask_position?.width).toBe(60);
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
    expect(fromPodModelLayers([observed.layer!])[0]).toMatchObject({
      opacity: 0.42,
      mask: { width: 60 },
      perspective: { tr: { x: 90 } },
    });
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
