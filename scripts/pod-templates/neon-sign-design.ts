import type { IArtwork, IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { LayerType } from "@pod/enums/layer";
import { NeonLayer } from "@pod/layers/neon/NeonLayer";
import { spectrumId } from "@pod/layers/neon/spectrum";
import { newMaterial } from "@pod/utils/artwork/material";

export const backdropRef = "/api/customization/media/template-neon-sign-backdrop";
export const previewRef = "/api/customization/media/template-neon-sign-preview";
export const rgbRef = "/pod-assets/neon/rgb_color_changing.png";
export const designWidth = 1000;
export const designHeight = 1000;

/** Original editable sign. All letters, borders and light effects are authored
 * layers; the backdrop bitmap supplies only optional matte texture and wash. */
export function neonSignDesign(): IArtwork {
  const layers: IArtworkLayer[] = [];
  function add(
    title: string,
    type: LayerType,
    tools: IArtworkLayerTools,
    property: IArtworkLayer["property"] = {},
    url?: string,
  ) {
    const id = layers.length + 1;
    layers.push({
      id,
      layer_id: id,
      title,
      type,
      pid: 0,
      index_layer: id,
      index_preview: id,
      visible: true,
      selectable: true,
      tools,
      property,
      ...(url ? { url } : {}),
    });
  }
  function rect(
    title: string,
    left: number,
    top: number,
    width: number,
    height: number,
    fill: string,
  ) {
    add(
      title,
      LayerType.COLOR,
      { left, top, width, height, angle: 0, originX: "left", originY: "top", fill },
      { base_color: { layerToggleOn: false, layerDefaultEnable: true, option: 0, colorOption: 2 } },
    );
  }
  function text(
    title: string,
    value: string,
    y: number,
    fontSize: number,
    fill: string,
    options: Partial<IArtworkLayerTools> = {},
    x = 500,
    width = 850,
  ) {
    add(
      title,
      LayerType.TEXT,
      {
        left: x,
        top: y,
        width,
        height: fontSize * 1.3,
        angle: 0,
        originX: "center",
        originY: "center",
        fontSize,
        fontFamily: "Arial",
        fontType: 1,
        fontUrl: "",
        fontSizeMode: "fixed",
        textAlign: "center",
        text: value,
        fill,
        ...options,
      },
      {
        base_text: { text: value, option: 1 },
        individuation_text: {
          option: 0,
          inputType: 1,
          inputParse: 1,
          layerToggleOn: false,
          layerDefaultEnable: true,
          colorOption: 2,
        },
      },
    );
  }
  function neon(
    title: string,
    value: string,
    top: number,
    height: number,
    fontSize: number,
    colorId: number,
    fill: string,
    strokeWidth: number,
    width = 790,
  ) {
    const color = NeonLayer.Colors.find((item) => item.id === colorId)?.color;
    add(
      title,
      LayerType.NEON,
      {
        left: (designWidth - width) / 2,
        top,
        width,
        height,
        angle: 0,
        originX: "left",
        originY: "top",
        fontSize,
        __fontSize: fontSize,
        fontFamily: "Arial",
        fontType: 1,
        fontUrl: "",
        textAlign: "center",
        fontSizeMode: "fixed",
        text: value,
        lineHeight: 1.18,
        fill,
        strokeEnable: true,
        strokeWidth,
        ...(color ? { stroke: color, shadowColor: color } : {}),
      },
      {
        neon: {
          text: value,
          title,
          inputLimit: 24,
          colors: Array.from(NeonLayer.Colors),
          colorCategory: colorId,
          inputColorChangeOn: true,
          colorTitle: "选择霓虹灯颜色",
          requiredOn: false,
        },
      },
    );
  }
  // Background + independent translucent textured layer.
  rect("底色 · Midnight ink", 0, 0, 1000, 1000, "#0a101d");
  add(
    "纹理 · 彩色环境光",
    LayerType.IMAGE,
    {
      left: 0,
      top: 0,
      width: 1000,
      height: 1000,
      angle: 0,
      originX: "left",
      originY: "top",
      opacity: 1,
    },
    { individuation_image: { option: 0, layerDefaultEnable: true, renderToCanvas: true } },
    backdropRef,
  );
  const brass = "#a27d51";
  const muted = "#4c4d58";
  const border = [
    [61, 68, 878, 2],
    [61, 930, 878, 2],
    [61, 70, 2, 860],
    [937, 70, 2, 860],
  ] as const;
  border.forEach(([x, y, w, h], i) => rect("外框 · " + (i + 1), x, y, w, h, brass));
  // Deco corners consist of short independent bars; move or recolor individually.
  [
    [84, 91, 134, 4],
    [84, 95, 4, 88],
    [782, 91, 134, 4],
    [912, 95, 4, 88],
    [84, 905, 134, 4],
    [84, 817, 4, 88],
    [782, 905, 134, 4],
    [912, 817, 4, 88],
  ].forEach(([x, y, w, h], i) => rect("装饰角 · " + (i + 1), x, y, w, h, muted));
  // Top identifier / curved text.
  text("顶部 · 夜间编号", "N O .  0 7", 121, 23, "#d6bf9b");
  text(
    "弧形标语 · THE CITY AFTER DARK",
    "THE CITY AFTER DARK",
    190,
    36,
    "#eed8b9,#d6b4d8,#c1e9e1",
    { curveEnable: true, curveRadius: 12, letterSpacing: 85 },
    500,
    760,
  );

  // Side stars and rules are also editable text and color layers.
  text("左侧星芒", "✦", 435, 40, "#eec695", {}, 130, 60);
  text("右侧星芒", "✦", 435, 40, "#eec695", {}, 870, 60);
  rect("左侧细线", 94, 469, 72, 2, "#6b5d60");
  rect("右侧细线", 834, 469, 72, 2, "#6b5d60");
  neon("霓虹主标题 · AFTER", "AFTER", 270, 180, 160, 16, "#fff4fb", 10);
  neon("流光霓虹 · HOURS", "HOURS", 450, 180, 160, spectrumId, "#eefffd", 10);
  // Animated badge: selected RGB mode has no fixed outline color by design.
  rect("徽标左线", 150, 721, 105, 2, "#6b6667");
  rect("徽标右线", 745, 721, 105, 2, "#6b6667");
  neon("动态霓虹 · OPEN LATE", "OPEN LATE", 678, 88, 54, 18, "#fefbf7", 5, 410);
  text("金箔铭牌 · NIGHT SHIFT", "NIGHT SHIFT  /  STUDIO", 838, 34, "#dca638", {
    letterSpacing: 100,
    material: {
      ...newMaterial("gold"),
      color: "#e9c48b",
      intensity: 95,
      roughness: 25,
      depth: 55,
      texture: 7,
    },
  });
  return {
    id: 1,
    name: "霓虹灯招牌 · AFTER HOURS",
    width: designWidth,
    high: designHeight,
    type: "1",
    style: "PNG-RGB",
    status: "0",
    publish: false,
    update: false,
    preview_image: previewRef,
    thumb_image: previewRef,
    clipart_categories: [],
    img_pool: [],
    templates: [
      { id: 1, tid: 1, name: "AFTER HOURS · 夜色霓虹", sort: 1, thumb_image: previewRef, layers },
    ],
    plan_config: {
      type: 1,
      title: "定制您的霓虹灯招牌",
      placeholder: "编辑文字和霓虹灯颜色",
      materialLight: { angle: 228, power: 78, elevation: 46 },
    },
  };
}
