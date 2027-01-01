import {
  prepareNativeTextPaint,
  type NativeTextOptions,
} from "@pod/components/ArtworkCanvas/native-text-paint";
import type { IArtworkLayer } from "@pod/types/artwork";
import { newMaterial } from "@pod/utils/artwork/material";

const WIDTH = 800,
  HEIGHT = 800;
const text = "Lorem Ipsum is simply dummy text of the printing and typesetting industry.";
const paragraph = {
  id: 866124,
  layer_id: 866124,
  pid: 0,
  type: "paragraph",
  title: "Paragraph",
  visible: true,
  selectable: true,
  tools: {
    left: 100,
    top: 120,
    width: 598,
    height: 225,
    angle: 0,
    originX: "left",
    originY: "top",
    fontSize: 50,
    __fontSize: 50,
    fontSizeMode: "fixed",
    fontFamily: "Arial",
    text,
    textAlign: "center",
    fill: "#000",
    lineHeight: 1.5,
  },
  property: {
    base_paragraph: { text, verticalAlign: "middle" },
    individuation_paragraph: { option: 0 },
  },
} as unknown as IArtworkLayer;
const layer = {
  ...paragraph,
  type: "text",
  title: "Text",
  tools: {
    ...paragraph.tools,
    left: 400,
    top: 355,
    width: 500,
    height: 70,
    fontSize: 53,
    __fontSize: 53,
    text: "Hello عربية नमस्ते",
    fill: "#ff0000,#0044ff",
    letterSpacing: 10,
  },
  property: { base_text: { text: "Hello عربية नमस्ते" } },
} as unknown as IArtworkLayer;

function pixels(ctx: CanvasRenderingContext2D) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity,
    outside = 0,
    pixels = 0,
    red = 0,
    blue = 0,
    gold = 0;
  const rgba = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      const [r, g, b, a] = rgba.subarray((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 4);
      if (a < 12) continue;
      pixels++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (r > 150 && b < 80) red++;
      if (b > 150 && r < 80) blue++;
      if (r > 100 && r > b * 1.4 && g > b) gold++;
      if (x < 100 || x >= 698 || y < 120 || y >= 345) outside++;
    }
  return {
    left,
    right,
    top,
    bottom,
    pixels,
    outside,
    red,
    blue,
    gold,
    topGap: top - 120,
    bottomGap: 344 - bottom,
  };
}

declare global {
  interface Window {
    directTextTest: typeof directTextTest;
  }
}
async function directTextTest() {
  let svgNodes = 0,
    svgBlobs = 0;
  const originalNS = document.createElementNS.bind(document);
  document.createElementNS = ((
    ns: string | null,
    tag: string,
    options?: ElementCreationOptions,
  ) => {
    if (ns === "http://www.w3.org/2000/svg") svgNodes++;
    return originalNS(ns, tag, options);
  }) as typeof document.createElementNS;
  const originalURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = ((blob: Blob) => {
    if (blob.type.includes("svg")) svgBlobs++;
    return originalURL(blob);
  }) as typeof URL.createObjectURL;
  const calls: string[] = [];
  const originalFill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth?) {
    calls.push(text);
    if (maxWidth === undefined) originalFill.call(this, text, x, y);
    else originalFill.call(this, text, x, y, maxWidth);
  };
  async function render(l: IArtworkLayer, opts: NativeTextOptions = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const begin = calls.length;
    const paint = await prepareNativeTextPaint(l, opts);
    paint.draw(ctx);
    const result = { ...pixels(ctx), calls: calls.slice(begin) };
    paint.dispose?.();
    return result;
  }
  const paragraphs = [];
  for (const editor of [true, false])
    for (const align of ["middle", "top"] as const) {
      paragraph.property.base_paragraph!.verticalAlign = align;
      paragraphs.push({ editor, align, ...(await render(paragraph, { editor })) });
    }
  const straight = await render(layer);
  const latin = await render({
    ...layer,
    tools: { ...layer.tools, text: "Curve", curveEnable: true, curveRadius: 100 },
  });
  const arabicText = "العربية جميلة नमस्ते";
  const shaped = await render({
    ...layer,
    tools: {
      ...layer.tools,
      text: arabicText,
      curveEnable: true,
      curveRadius: -65,
      shadowEnabled: true,
      shadowColor: "#008844",
      shadowLighting: {
        angle: 243.434948822922,
        elevation: 45,
        power: 100,
        distance: Math.hypot(3, 6),
      },
      shadowBlur: 2,
    },
  });
  const gold = await render(
    {
      ...layer,
      tools: {
        ...layer.tools,
        text: "Gold",
        material: newMaterial("gold"),
        strokeEnable: true,
        strokeWidth: 2,
        stroke: "#303030",
      },
    },
    { light: { angle: 45, power: 80, elevation: 60 } },
  );
  const bareGold = await render({
    ...layer,
    tools: {
      ...layer.tools,
      text: "Gold without stroke",
      material: newMaterial("gold"),
      strokeEnable: false,
    },
  });
  return { paragraphs, straight, latin, shaped, gold, bareGold, arabicText, svgNodes, svgBlobs };
}
window.directTextTest = directTextTest;
