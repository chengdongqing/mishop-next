import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEditorContext } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { NativeCanvasSurface, SceneOrder } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { NativeArtworkLayer } from "@pod/components/ArtworkCanvas/NativeArtworkLayer";
import { NeonLayer as MockupNeon } from "./legacy-rendering/NeonLayer";
import EditorNeon from "./legacy-rendering/editor-neon-layer";
import { prepareNativeNeonPaint } from "@pod/components/ArtworkCanvas/neon-paint";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { LayerType } from "@pod/enums/layer";
import { NeonLayer } from "@pod/layers/neon/NeonLayer";
import { NeonLayerForm } from "@pod/layers/neon/NeonLayerForm";
import { spectrumId, spectrumName } from "@pod/layers/neon/spectrum";
import createArtworkCanvas from "@pod/utils/artwork/createArtworkCanvas";
const width = 440,
  height = 220;
const layer: IArtworkLayer = {
  id: 123,
  layer_id: 123,
  title: "Spectrum",
  type: LayerType.NEON,
  index_layer: 0,
  index_preview: 0,
  visible: true,
  selectable: true,
  pid: 0,
  property: {
    neon: {
      text: "NEON FLOW",
      colors: NeonLayer.Colors,
      inputColorChangeOn: true,
      colorCategory: spectrumId,
    },
  },
  tools: {
    left: 30,
    top: 45,
    width: 380,
    height: 130,
    angle: 0,
    text: "NEON FLOW",
    fontFamily: "Arial",
    fontSize: 48,
    lineHeight: 1.15,
    textAlign: "center",
    fill: "#ffffff",
    strokeEnable: true,
    strokeWidth: 7,
  },
};
const layers = [layer];
const artwork = {
  id: 1,
  width,
  high: height,
  templates: [{ id: 1, tid: 1, layers }],
  plan_config: {},
  clipart_categories: [],
} as unknown as IArtwork;
const style = { width, height, display: "block", background: "#18141f" };
function Demo() {
  return (
    <NextIntlClientProvider locale="en" messages={{}} timeZone="UTC">
      <ArtworkEditorContext artwork={null}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <div id="svg-editor" style={style}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
              <EditorNeon
                layer={layer}
                zoom={1}
                cachedRect={null}
                isActive={false}
                onClick={() => {}}
              />
            </svg>
          </div>
          <div id="svg-preview" style={style}>
            <ArtworkMockupProvider layers={layers} builtin={false}>
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                <MockupNeon layer={layer} />
              </svg>
            </ArtworkMockupProvider>
          </div>
          <div id="native-frame" style={style}>
            <canvas width={width} height={height} />
          </div>
          <div id="native-live" style={style}>
            <NativeCanvasSurface width={width} height={height}>
              <SceneOrder ids={[layer.id]} />
              <NativeArtworkLayer layer={layer} />
            </NativeCanvasSurface>
          </div>
          <div id="svg-frozen" style={style}>
            <ArtworkMockupProvider layers={layers} builtin>
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
                <MockupNeon layer={layer} />
              </svg>
            </ArtworkMockupProvider>
          </div>
        </div>
      </ArtworkEditorContext>
    </NextIntlClientProvider>
  );
}
createRoot(document.querySelector("#app")!).render(<Demo />);
const native = prepareNativeNeonPaint(layer, { clockKey: {} });
async function setNativeFrame(time: number) {
  const paint = await native;
  const ctx = document.querySelector<HTMLCanvasElement>("#native-frame canvas")!.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);
  paint.draw(ctx, time);
}
async function validateBuyerForm() {
  const names: Record<string, string> = {};
  const original = document.documentElement.lang;
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    document.documentElement.lang = locale;
    const draft = structuredClone(layer);
    draft.property.neon!.colorCategory = 1;
    const groups = await new NeonLayerForm(
      draft,
      [],
      "$",
      locale === "ar" ? "rtl" : "ltr",
    ).create();
    const item = groups.find((group) =>
      group.children.some((child) =>
        child.select?.options?.some((option) => option.id === spectrumId),
      ),
    )!.children[0];
    const option = item.select!.options!.find((option) => option.id === spectrumId)!;
    names[locale] = option.name;
    await item.updateLayer(option);
    if (draft.property.neon!.colorCategory !== spectrumId)
      throw Error("Real buyer form did not preserve selected effect");
    const saved = JSON.parse(JSON.stringify(draft)) as IArtworkLayer;
    if (
      saved.property.neon?.colorCategory !== spectrumId ||
      saved.property.neon.colors?.find((choice) => choice.id === spectrumId)?.name !== spectrumName
    )
      throw Error("Effect not persisted or saved label localized unexpectedly");
  }
  document.documentElement.lang = original;
  return names;
}
async function validateCapture() {
  const canvasA = await createArtworkCanvas({
    artwork,
    layers,
    formGroups: [],
    engine: "canvas",
    strictAssets: true,
  });
  const canvasB = await createArtworkCanvas({
    artwork,
    layers,
    formGroups: [],
    engine: "canvas",
    strictAssets: true,
  });
  const svgA = await createArtworkCanvas({
    artwork,
    layers,
    formGroups: [],
    engine: "svg",
    strictAssets: true,
  });
  const svgB = await createArtworkCanvas({
    artwork,
    layers,
    formGroups: [],
    engine: "svg",
    strictAssets: true,
  });
  const pixels = (canvas: typeof canvasA) =>
    canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  const a = pixels(canvasA),
    b = pixels(canvasB),
    s = pixels(svgA),
    t = pixels(svgB);
  const diff = (p: Uint8ClampedArray, q: Uint8ClampedArray) =>
    p.reduce((sum, v, i) => sum + Math.abs(v - q[i]), 0);
  const alpha = (p: Uint8ClampedArray) => p.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0);
  return { canvasDiff: diff(a, b), svgDiff: diff(s, t), nativeAlpha: alpha(a), svgAlpha: alpha(s) };
}
Object.assign(window, { setNativeFrame, validateBuyerForm, validateCapture });
