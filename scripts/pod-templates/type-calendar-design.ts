import type { IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { LayerType, ColorOption, TextInputType } from "@pod/enums/layer";

export const width = 1200;
export const height = 1500;
export const previewRef = "/api/customization/media/type-calendar-preview";
const ink = "#193F40";
const accent = "#B65B49";
const cream = "#F8F1E4";
const muted = "#826A53";
const layers: IArtworkLayer[] = [];
function add(
  title: string,
  type: LayerType,
  tools: Partial<IArtworkLayerTools>,
  property: IArtworkLayer["property"] = {},
  selectable = true,
) {
  const id = 440000 + layers.length + 1;
  layers.push({
    id,
    layer_id: id,
    pid: 0,
    title,
    index_layer: layers.length + 1,
    index_preview: layers.length + 1,
    visible: true,
    selectable,
    type,
    property,
    tools: {
      left: 0,
      top: 0,
      width: 100,
      height: 100,
      angle: 0,
      originX: "left",
      originY: "top",
      ...tools,
    },
  });
}
function rect(
  title: string,
  left: number,
  top: number,
  w: number,
  h: number,
  fill: string,
  editable = false,
) {
  add(
    title,
    LayerType.COLOR,
    { left, top, width: w, height: h, fill },
    {
      base_color: {
        title,
        colorTitle: `${title}颜色`,
        layerToggleOn: false,
        layerDefaultEnable: true,
        option: editable ? 1 : 0,
        colorOption: ColorOption.COLOR_PICKER,
      },
    },
    true,
  );
}
function type(
  title: string,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  fontFamily: string,
  fill: string,
  spacing = 0,
  options: {
    editable?: boolean;
    align?: "left" | "center" | "right";
    curve?: number;
    width?: number;
    height?: number;
  } = {},
) {
  const align = options.align ?? "center";
  add(
    title,
    LayerType.TEXT,
    {
      left: x,
      top: y,
      width: options.width ?? Math.min(1050, Math.ceil(text.length * fontSize * 0.73)),
      height: options.height ?? Math.ceil(fontSize * 1.5),
      originX: "center",
      originY: "center",
      fontSize,
      fontFamily,
      fontType: 1,
      fontUrl: "",
      text,
      fill,
      textAlign: align,
      letterSpacing: spacing,
      ...(options.curve ? { curveEnable: true, curveRadius: options.curve } : {}),
    },
    {
      base_text: {
        text,
        option: 1,
        ...(options.editable && !options.curve
          ? { scaleOn: true, fixedWidth: options.width ?? 980 }
          : {}),
      },
      individuation_text: {
        title,
        option: options.editable ? 1 : 0,
        inputType: TextInputType.NORMAL,
        inputParse: 1,
        requiredOn: false,
        layerToggleOn: false,
        layerDefaultEnable: true,
        inputColorChangeOn: !!options.editable && !fill.includes(","),
        colorOption: ColorOption.COLOR_PICKER,
        colorTitle: `${title}颜色`,
        allowEmoji: true,
        inputLimit: options.curve ? 28 : 48,
      },
    },
  );
}
rect("纸张背景", 0, 0, width, height, cream, true);
rect("上边框", 54, 54, 1092, 3, ink);
rect("下边框", 54, 1443, 1092, 3, ink);
rect("左边框", 54, 54, 3, 1392, ink);
rect("右边框", 1143, 54, 3, 1392, ink);
// A second delicate frame echoes a letterpress certificate.
rect("上细边框", 70, 70, 1060, 1, accent);
rect("下细边框", 70, 1429, 1060, 1, accent);
rect("左细边框", 70, 70, 1, 1360, accent);
rect("右细边框", 1129, 70, 1, 1360, accent);
type("上方小标题", "A  D A Y  T O  R E M E M B E R", 600, 111, 23, "Arial", muted, 88);
type("弧形纪念短语", "THE DAY OUR STORY BEGAN", 600, 175, 37, "Arial", accent, 150, {
  editable: true,
  curve: 25,
  width: 850,
  height: 210,
});
// Multi-color authored fill gives the ampersand a distinct warm accent.
const nameColors = [ink, ink, ink, accent, ink, ink, ink, ink, ink].join(",");
type("姓名 / 名字", "AVA & NOAH", 600, 382, 104, "Georgia", nameColors, 10, {
  editable: true,
  width: 1000,
  height: 142,
});
type("副标题", "ONE DATE · A LIFETIME OF MEMORIES", 600, 488, 25, "Arial", ink, 112);
rect("标题分隔线左", 145, 535, 420, 2, ink);
rect("标题分隔线右", 635, 535, 420, 2, ink);
type("分隔线装饰", "◆", 600, 535, 26, "Arial", accent, 0);
// Native Calendar layer: consumers can pick any date, and calendar text/highlight update.
add(
  "纪念日期",
  LayerType.CALENDAR,
  {
    left: 237,
    top: 527,
    width: 790,
    height: 656,
    fill: ink,
    border: ink,
    borderWidth: 1,
    fontFamily: "Arial",
    fontType: 1,
    fontUrl: "",
  },
  {
    calendar: {
      title: "选择纪念日期",
      requiredOn: true,
      selectedDate: "2027-04-17",
      layerToggle: true,
      layerDefaultEnable: true,
      layerToggleOn: false,
      option: 1,
      colorOption: ColorOption.COLOR_PICKER,
      highlightIcon: "heart",
      customSvgContent: "",
      customImageUrl: "",
      imageIsSquare: true,
      dateCentered: true,
      iconColor: accent,
      iconScale: 1,
      iconOffsetY: 0,
      personalization: 1,
      highlightEnabled: true,
      locale: "en-US",
      firstDayOfWeek: 1,
      weekdayDisplayType: 1,
      textCase: 0,
      textRightToLeft: false,
      reverseLetters: false,
      moduleToggle: true,
      moduleDefaultEnable: true,
      inputColorChangeOn: true,
      colorTitle: "日历颜色",
      inputFontChangeOn: false,
      hideDateSelection: false,
    },
  },
);
rect("页脚色块", 119, 1138, 962, 240, ink, true);
type(
  "页脚小标题",
  "F O R   A L L   T H E   D A Y S   T O   C O M E",
  600,
  1179,
  18,
  "Arial",
  "#EBC1A1",
  125,
);
const message = "Of all the days on the calendar,\nyou are my favorite.";
add(
  "专属祝福 / 段落",
  LayerType.PARAGRAPH,
  {
    left: 167,
    top: 1204,
    width: 866,
    height: 133,
    fontSize: 40,
    __fontSize: 40,
    fontSizeMode: "fixed",
    fontFamily: "Georgia",
    fontType: 1,
    fontUrl: "",
    text: message,
    fill: cream,
    textAlign: "center",
    lineHeight: 1.35,
  },
  {
    base_paragraph: { text: message, verticalAlign: "middle" },
    individuation_paragraph: {
      title: "专属祝福",
      option: 1,
      inputParse: 1,
      inputWordWrapOn: true,
      layerDefaultEnable: true,
      layerToggleOn: false,
      inputLimit: 160,
      inputColorChangeOn: true,
      colorOption: ColorOption.COLOR_PICKER,
      colorTitle: "祝福文字颜色",
      allowEmoji: true,
    },
  },
);
type("页脚装饰", "✦", 600, 1350, 23, "Georgia", "#EBC1A1");

export const typeCalendarDesign = {
  name: "字体与日历·纪念日",
  width,
  high: height,
  type: "1",
  style: "PNG-RGB",
  preview_image: previewRef,
  thumb_image: previewRef,
  plan_config: { type: 1, title: "纪念日期", placeholder: "选择您的纪念日" },
  img_pool: [],
  templates: [{ id: 440999, tid: 440999, name: "纪念日海报", sort: 1, layers }],
};
export const typeCalendarLayers = layers;
