// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vite-plus/test";
import {
  ArtworkEditorContext,
  useEditorApi,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtwork } from "@pod/types/artwork";
import { MaterialSettings } from "./material-settings";
import { MaterialPaint } from "../../../../../../../tests/scripts/fixtures/legacy-rendering/MaterialPaint";
import { newMaterial, material } from "@pod/utils/artwork/material";

vi.mock("@/i18n/admin/editor-client", () => ({ useEditorT: () => (phrase: string) => phrase }));
it("previews finishes without touching history and restores original ink on undo", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const artwork = {
    id: 12,
    templates: [
      { id: 1, layers: [{ id: 2, type: "text", tools: { fill: "#554433" }, property: {} }] },
    ],
    plan_config: {},
  } as unknown as IArtwork;
  const host = document.createElement("div");
  const root = createRoot(host);
  let api!: ReturnType<typeof useEditorApi>;
  function Panel() {
    api = useEditorApi();
    return <MaterialSettings />;
  }
  try {
    await act(async () =>
      root.render(
        <ArtworkEditorContext artwork={artwork} layerId="2">
          <Panel />
        </ArtworkEditorContext>,
      ),
    );
    const get = () => selectCurrentLayer(api.getState())!.tools;
    const button = (name: string) =>
      Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.endsWith(name))!;
    expect(host.querySelectorAll("svg[viewBox='0 0 80 44']")).toHaveLength(6);
    act(() => {
      button("烫金").dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    expect(api.getState().hoverFinish).toBe("gold");
    expect(get().material).toBeUndefined();
    expect(api.getState().canUndo).toBe(false);
    await act(async () => button("烫金").click());
    expect(get().material?.finish).toBe("gold");
    expect(api.getState().hoverFinish).toBeNull();
    expect(host.textContent).toContain("工艺颜色");
    expect(host.textContent).not.toContain("画布工艺预览");
    act(() => api.getState().actions.undo());
    expect(get().material).toBeUndefined();
    act(() => api.getState().actions.redo());
    expect(get().material?.finish).toBe("gold");
    const name = host.querySelector<HTMLInputElement>('input[aria-label="名称"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        name,
        "Honey",
      );
      name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("保存预设").click());
    expect(api.getState().artwork?.plan_config.materialPresets?.[0].effect.finish).toBe("gold");
    await act(async () => button("普通").click());
    expect(get().material).toBeUndefined();
    expect(get().fill).toBe("#554433");
    await act(async () => button("Honey").click());
    expect(get().material?.finish).toBe("gold");
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="删除 Honey"]')!.click(),
    );
    expect(api.getState().artwork?.plan_config.materialPresets).toEqual([]);
    expect(get().material?.finish).toBe("gold");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
it("respects local light overrides, layer rotation and safe color inputs", () => {
  const effect = newMaterial("silver");
  const render = () =>
    renderToStaticMarkup(
      <svg>
        <MaterialPaint
          id="test"
          size={55}
          rotation={10}
          effect={effect}
          light={{ angle: 60, power: 48 }}
        />
      </svg>,
    );
  expect(render()).toContain("rotate(50)");
  expect(render()).toContain('azimuth="50"');
  expect(render()).toContain("feDiffuseLighting");
  expect(render()).toContain("feSpecularLighting");
  effect.lighting = { angle: 120, power: 88 };
  expect(render()).toContain("rotate(110)");
  expect(render()).toContain('azimuth="110"');
  expect(material({ ...effect, color: "url(#foreign)", depth: 999 })).toMatchObject({
    color: effect.color,
    depth: 100,
  });
});

it("changes material highlights with elevation without changing legacy defaults", () => {
  const effect = newMaterial("gold");
  const render = (elevation?: number) =>
    renderToStaticMarkup(
      <svg>
        <MaterialPaint
          id="elev"
          size={55}
          effect={effect}
          light={{ angle: 60, power: 72, elevation }}
        />
      </svg>,
    );
  expect(render()).toEqual(render(45));
  expect(render(10)).not.toEqual(render(80));
  expect(render(90)).toContain('dx="0" dy="0" result="shift"');
});
