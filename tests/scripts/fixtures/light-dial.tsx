import { useState } from "react";
import { ConfigProvider } from "antd";
import { artworkEditorTheme, darkArtworkEditorTheme } from "@pod/features/standalone/admin-theme";
import { MaterialSettings } from "@pod/features/(admin)/artwork-editor/layers/text-layer/material-settings";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEngineContext } from "@/contexts/artwork-engine";
import {
  ArtworkEditorContext,
  useEditor,
  useEditorApi,
  selectLayers,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import { NativeArtworkLayer } from "@pod/components/ArtworkCanvas/NativeArtworkLayer";
import { NativeCanvasSurface, SceneOrder } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import ShadowControl from "@pod/features/(admin)/artwork-editor/toolbar/controls/shadow-control";
import { GlobalLightControl } from "@pod/features/(admin)/artwork-editor/toolbar/controls/global-light-control";
import { LayerType, ImageLayerOption } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { shadowPaint } from "@pod/utils/artwork/shadow";

const bitmap = document.createElement("canvas");
bitmap.width = 70;
bitmap.height = 60;
const imageCtx = bitmap.getContext("2d")!;
imageCtx.fillStyle = "#31a85a";
imageCtx.fillRect(0, 0, 70, 60);
const url = bitmap.toDataURL();
const shadow = {
  shadowEnabled: true,
  shadowFollowLight: false,

  shadowBlur: 4,
  shadowColor: "#9c3820",
};
function layer(
  id: number,
  type: LayerType,
  tools: Partial<IArtworkLayer["tools"]>,
  property: IArtworkLayer["property"] = {},
  image?: string,
): IArtworkLayer {
  return {
    id,
    layer_id: id,
    pid: 0,
    index_layer: id,
    index_preview: id,
    type,
    title: "Layer " + id,
    visible: true,
    selectable: true,
    property,
    url: image,
    tools: {
      left: 0,
      top: 0,
      width: 70,
      height: 60,
      angle: 0,
      ...shadow,
      shadowLighting: {
        angle:
          (301.6075022462489 + (type === LayerType.IMAGE ? 0 : (tools.angle ?? 0)) + 360) % 360,
        elevation: 45,
        power: 100,
        distance: Math.hypot(8, 13),
      },
      ...tools,
    },
  };
}
const layers = [
  layer(
    1,
    LayerType.IMAGE,
    { left: 55, top: 50, angle: 20, opacity: 1 },
    { imageUpload: { type: 2 }, individuation_image: { option: ImageLayerOption.NO } },
    url,
  ),
  layer(
    2,
    LayerType.TEXT,
    {
      left: 290,
      top: 85,
      width: 155,
      height: 60,
      angle: -30,
      originX: "center",
      originY: "center",
      fontFamily: "Georgia",
      fontSize: 36,
      text: "Text",
      textAlign: "center",
      fill: "#171717",
    },
    { base_text: { text: "Text", option: 1 } },
  ),
  layer(
    3,
    LayerType.TEXT,
    {
      left: 115,
      top: 215,
      width: 180,
      height: 65,
      angle: 25,
      originX: "center",
      originY: "center",
      fontFamily: "Arial",
      fontSize: 28,
      text: "Curved",
      textAlign: "center",
      fill: "#171717",
      curveEnable: true,
      curveRadius: 130,
    },
    { base_text: { text: "Curved", option: 1 } },
  ),
  layer(
    4,
    LayerType.PARAGRAPH,
    {
      left: 235,
      top: 165,
      width: 170,
      height: 110,
      angle: 10,
      fontFamily: "Arial",
      fontSize: 25,
      lineHeight: 1.1,
      text: "Line one\nLine two",
      textAlign: "center",
      fill: "#171717",
    },
    {
      base_paragraph: { text: "Line one\nLine two", verticalAlign: "middle" },
      individuation_paragraph: { option: 0, inputLineLimit: 2 },
    },
  ),
];
const artwork = {
  id: 27,
  name: "Local shadow",
  width: 460,
  high: 310,
  publish: true,
  templates: [{ id: 1, tid: 1, sort: 1, name: "Template", layers }],
  plan_config: {
    type: 0,
    title: "",
    placeholder: "",
    materialLight: { angle: 225, elevation: 45, power: 72 },
  },
} as unknown as IArtwork;
const calls: { x: number; y: number; blur: number; color: string }[] = [];
const drawImage = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage = function (
  this: CanvasRenderingContext2D,
  ...args: unknown[]
) {
  if (
    this.shadowBlur > 0 &&
    (this.shadowColor === "#9c3820" ||
      (this.shadowColor.includes("156") && this.shadowColor.includes("56")))
  )
    calls.push({
      x: this.shadowOffsetX,
      y: this.shadowOffsetY,
      blur: this.shadowBlur,
      color: this.shadowColor,
    });
  return Reflect.apply(drawImage, this, args);
} as typeof drawImage;
function Panel() {
  const api = useEditorApi();
  const document = useEditor((s) => s.artwork)!;
  const current = useEditor(selectLayers);
  const selected = useEditor((s) => s.currentLayerId);
  const actions = useEditor((s) => s.actions);
  if (!document) return null;
  Object.assign(window, {
    shadowCalls: calls,
    flushLightHistory: () => actions.flushHistory(),
    undoLight: () => actions.undo(),
    redoLight: () => actions.redo(),
    selectedShadowLayer: () => api.getState().currentLayerId,
    clearShadowCalls: () => {
      calls.length = 0;
    },
    shadowState: (id: number) => {
      const state = api.getState(),
        layer = selectLayers(state).find((item) => item.id === id)!;
      return {
        tools: layer.tools,
        light: state.artwork?.plan_config?.materialLight,
        worldPaint: shadowPaint(layer.tools, state.artwork?.plan_config?.materialLight),
        paint: shadowPaint(
          layer.tools,
          state.artwork?.plan_config?.materialLight,
          layer.type === "image" ? 0 : layer.tools.angle,
        ),
      };
    },
  });
  return (
    <>
      <ShadowControl />
      <GlobalLightControl />
      <div style={{ display: "inline-flex", gap: 8, marginLeft: 160 }}>
        {current.map((item) => (
          <button key={item.id} onClick={() => actions.setSelection({ currentLayerId: item.id })}>
            Layer {item.id}
          </button>
        ))}
      </div>
      {selected === 2 && (
        <div style={{ width: 260, position: "absolute", left: 20, top: 650 }}>
          <MaterialSettings />
        </div>
      )}
      <div style={{ display: "flex", gap: 15 }}>
        <div id="svg" style={{ width: 460 }}>
          <ArtworkEngineContext.Provider value="svg">
            <ArtworkMockup artwork={document} layers={current} formGroups={[]} idSuffix="_effect" />
          </ArtworkEngineContext.Provider>
        </div>
        <div id="canvas" style={{ width: 460 }}>
          <ArtworkEngineContext.Provider value="canvas">
            <ArtworkMockup artwork={document} layers={current} formGroups={[]} idSuffix="_editor" />
          </ArtworkEngineContext.Provider>
        </div>
      </div>
      <div id="native-editor" style={{ width: 460 }}>
        <NativeCanvasSurface width={460} height={310}>
          <SceneOrder ids={current.map((item) => item.id)} />
          {current.map((item) => (
            <NativeArtworkLayer
              key={item.id}
              layer={item}
              light={document.plan_config.materialLight}
              editor
            />
          ))}
        </NativeCanvasSurface>
      </div>
    </>
  );
}
function ThemedFixture() {
  const [dark, setDark] = useState(false);
  Object.assign(window, { setLightFixtureDark: setDark });
  return (
    <ConfigProvider theme={dark ? darkArtworkEditorTheme : artworkEditorTheme}>
      <div
        style={{
          background: dark ? "#17191d" : "#fff",
          color: dark ? "#e9e9eb" : "#333",
          minHeight: "100vh",
        }}
      >
        <NextIntlClientProvider locale="en" messages={{}}>
          <ArtworkEditorContext artwork={artwork} layerId="1">
            <Panel />
          </ArtworkEditorContext>
        </NextIntlClientProvider>
      </div>
    </ConfigProvider>
  );
}
createRoot(document.querySelector("#app")!).render(<ThemedFixture />);
