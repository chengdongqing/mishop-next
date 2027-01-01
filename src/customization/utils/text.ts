import { wrappedTextInset } from "@pod/utils/artwork/text-sizing";
import { layoutParagraph, paragraphMeasureContext } from "@pod/utils/artwork/paragraph-layout";
import { wrapMeasuredText } from "@pod/utils/artwork/wrap-measured-text";
// 在`measureText`里面重复使用
// 避免safari浏览器中因为频繁创建和销毁导致性能问题
let measurements: [HTMLDivElement, HTMLDivElement] | null = null;
function getMeasurements(): [HTMLDivElement, HTMLDivElement] {
  if (measurements) return measurements;
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    width: "10000px",
    height: "10000px",
    position: "fixed",
    left: "-9999px",
    opacity: "0",
    pointerEvents: "none",
  });
  host.className = "text-measure-container";
  const single = document.createElement("div"),
    paragraph = document.createElement("div");
  single.style.position = paragraph.style.position = "absolute";
  host.append(single, paragraph);
  document.body.append(host);
  return (measurements = [single, paragraph]);
}
const fontLoads = new Map<string, Promise<void>>();

/**
 * 加载字体
 *
 * @param fontFamily 字体名称
 * @param fontUrl 字体文件路径
 * @param throwError 是否抛出错误
 */
export async function loadFont(fontFamily: string, fontUrl: string, throwError = false) {
  try {
    if (!fontUrl) return;
    const key = fontFamily + "|" + fontUrl;
    let promise = fontLoads.get(key);
    if (!promise) {
      promise = (async () => {
        const fontFace = new FontFace(fontFamily, `url(${fontUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
      })();
      fontLoads.set(key, promise);
    }
    try {
      await promise;
    } catch (e) {
      fontLoads.delete(key);
      throw e;
    }
  } catch (e) {
    if (throwError) {
      throw e;
    } else {
      console.error(`字体【${fontFamily}】加载失败`);
    }
  }
}

/**
 * 测量文字宽高
 * 暂仅支持单行文字
 *
 * @param text 文字内容
 * @param fontSize 文字大小
 * @param fontFamily 字体
 * @param extra 额外的参数
 */
export function measureText(
  text: string,
  fontSize: number,
  fontFamily: string,
  extra: {
    // 行高
    lineHeight?: number;
    // 最大宽
    maxWidth?: number;
    // 文字间距
    letterSpacing?: number;
    // 空格处理方式
    whiteSpace?: "pre" | "pre-wrap";
    // 是否测量段落
    isParagraph?: boolean;
  } = {},
) {
  const { lineHeight = 1, maxWidth, letterSpacing = 0, whiteSpace = "pre" } = extra;

  // 包含内容元素
  const [single, paragraph] = getMeasurements();
  const testDiv = extra.isParagraph ? paragraph : single;
  testDiv.style.fontSize = `${fontSize}px`;
  testDiv.style.fontFamily = `'${fontFamily}'`;
  if (maxWidth) {
    testDiv.style.maxWidth = `${maxWidth}px`;
  } else {
    testDiv.style.maxWidth = "inherit";
  }
  testDiv.style.lineHeight = lineHeight.toString();
  if (letterSpacing) {
    testDiv.style.letterSpacing = `${letterSpacing}px`;
  } else {
    testDiv.style.letterSpacing = "0";
  }
  testDiv.style.whiteSpace = whiteSpace;
  testDiv.textContent = text;

  const { width, height } = testDiv.getBoundingClientRect();

  return {
    width,
    height,
  };
}

/**
 * 首字母转大写
 *
 * @param text 文本
 */
export function capitalizeWords(text: string) {
  return text.replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * 复制文本
 *
 * @param text 文本
 */
export function copyText(text: string) {
  return window.navigator.clipboard.writeText(text);
}

// Reuse one Canvas text metrics context. Canvas measures real installed fonts
// without forcing a hidden HTML layout for every candidate word. SVG getBBox
// still verifies final wrapped ink in the font fitter.
let wrapMeasureContext: CanvasRenderingContext2D | null | undefined;
function wrappedWidthMeasure(
  fontSize: number,
  fontFamily: string,
  letterSpacing: number,
  lineHeight: number,
) {
  if (wrapMeasureContext === undefined) {
    try {
      wrapMeasureContext = document.createElement("canvas").getContext("2d");
    } catch {
      wrapMeasureContext = null;
    }
  }
  const ctx = wrapMeasureContext;
  if (ctx && (!letterSpacing || "letterSpacing" in ctx)) {
    ctx.font = `${fontSize}px ${JSON.stringify(fontFamily)}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${letterSpacing}px`;
    return (text: string) => {
      const metrics = ctx.measureText(text);
      return Math.max(
        metrics.width,
        (metrics.actualBoundingBoxLeft || 0) + (metrics.actualBoundingBoxRight || 0),
      );
    };
  }
  return (text: string) =>
    measureText(text, fontSize, fontFamily, {
      lineHeight,
      letterSpacing,
      isParagraph: true,
    }).width;
}

/**
 * 创建文本段落的换行
 *
 * @param text 文本内容
 * @param fontSize 字体大小
 * @param fontFamily 字体
 * @param maxWidth 最大宽度
 * @param lineHeight 行高
 * @param maxLines 限制的行数
 */
export function createWrappedLines({
  text,
  fontSize,
  fontFamily,
  maxWidth,
  lineHeight,
  maxLines,
  letterSpacing = 0,
}: {
  text: string;
  fontSize: number;
  fontFamily: string;
  maxWidth: number;
  lineHeight: number;
  maxLines?: number;
  letterSpacing?: number;
}): { text: string; dy: number }[] {
  const dy = fontSize * lineHeight;

  // A configured manual line limit disables auto
  // wrapping. The fit rejects too many explicit lines, never drops text.
  if (maxLines !== undefined) return text.split("\n").map((value) => ({ text: value, dy }));
  return wrapMeasuredText(
    text,
    maxWidth,
    wrappedWidthMeasure(fontSize, fontFamily, letterSpacing, lineHeight),
  ).map((value) => ({ text: value, dy }));
}

/**
 * 自动适配字体大小
 *
 * @param text 文本内容
 * @param options 样式选项
 */
export function autoFitFontSize(
  text: string,
  options: {
    containerWidth: number;
    containerHeight: number;
    minFontSize?: number;
    maxFontSize?: number;
    currentFontSize?: number;
    fontFamily?: string;
    lineHeight?: number;
    strokeWidth?: number;
    maxLines?: number;
    verticalAlign?: string;
    strictInk?: boolean;
    letterSpacing?: number;
    letterSpacingEm?: number;
    textAlign?: "left" | "center" | "right";
    textAnchor?: "start" | "middle" | "end";
    rightToLeft?: boolean;
    skewX?: number;
    skewY?: number;
  },
): number {
  const {
    containerWidth: initialContainerWidth,
    containerHeight,
    minFontSize = 1,
    maxFontSize = 100,
    fontFamily = "Arial",
    lineHeight = 1.5,
    strokeWidth = 0,
    maxLines,
    verticalAlign,
    strictInk = false,
    letterSpacing = 0,
    letterSpacingEm = 0,
    textAlign = "center",
    rightToLeft = false,
    skewX = 0,
    skewY = 0,
  } = options;
  // Fit both legacy and current layers with the same actual Canvas ink
  // measurements used by the editor/preview. Never construct hidden SVGs.
  const ctx = paragraphMeasureContext();
  const width = strictInk ? initialContainerWidth : initialContainerWidth - 10;
  if (!ctx || width <= 0 || containerHeight <= 0) return 0;
  let low = minFontSize,
    high = Math.floor(maxFontSize);
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    const spacing = letterSpacing + letterSpacingEm * size;
    const result = layoutParagraph(
      ctx,
      {
        text,
        width,
        height: containerHeight,
        inset: strictInk ? wrappedTextInset(width, size, strokeWidth) : strokeWidth + 1,
        lineHeight,
        manual: maxLines !== undefined,
        top: verticalAlign === "top",
        align: textAlign,
        skewX,
        skewY,
      },
      {
        font: `${size}px ${JSON.stringify(fontFamily)}`,
        size,
        spacing,
        stroke: strokeWidth,
        direction: rightToLeft ? "rtl" : "ltr",
        fit: false,
      },
    );
    const legacyHeight = result.lines.length * size * lineHeight + 2 * strokeWidth;
    if (
      result.fits &&
      (strictInk || legacyHeight <= containerHeight) &&
      (maxLines === undefined || result.lines.length <= maxLines)
    )
      low = size + 1;
    else high = size - 1;
  }
  return Math.max(0, high);
}
