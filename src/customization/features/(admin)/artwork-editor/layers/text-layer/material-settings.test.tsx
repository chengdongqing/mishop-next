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
vi.mock("@pod/services/material-categories", () => ({
  fetchMaterialCategories: async () => ({
    ok: true,
    data: [
      {
        id: 10,
        name: "钱包工艺",
        type: "2",
        list: [
          { id: 11, name: "烫金", material: newMaterial("gold") },
          { id: 12, name: "镭射", material: newMaterial("holographic") },
        ],
      },
    ],
  }),
}));
it("keeps a disabled material panel empty and preserves saved legacy material", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const artwork = {
    id: 12,
    templates: [
      {
        id: 1,
        layers: [
          {
            id: 2,
            type: "text",
            tools: { fill: "#554433", material: newMaterial("gold") },
            property: { individuation_text: { inputMaterialChangeOn: false } },
          },
        ],
      },
    ],
    plan_config: {},
  } as unknown as IArtwork;
  const host = document.createElement("div"),
    root = createRoot(host);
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
    expect(host.textContent).toBe("");
    expect(selectCurrentLayer(api.getState())!.tools.material?.finish).toBe("gold");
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
