import { textFitInset, wrappedTextInset } from "@pod/utils/artwork/text-sizing";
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

  // A configured manual line limit retains its historical meaning (no auto
  // wrapping). The fit rejects too many explicit lines, never drops text.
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
    currentFontSize = maxFontSize,
    fontFamily = "Arial",
    lineHeight = 1.5,
    strokeWidth,
    maxLines,
    verticalAlign,
    strictInk = false,
    letterSpacing = 0,
    letterSpacingEm = 0,
    textAlign = "center",
    textAnchor = "middle",
    rightToLeft = false,
    skewX = 0,
    skewY = 0,
  } = options;
  let containerWidth = initialContainerWidth;
  if (!strictInk) containerWidth -= 10;
  let fontSize = currentFontSize;

  // 创建 SVG 元素
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "1");
  svg.setAttribute("height", "1");
  svg.style.overflow = "visible";
  svg.style.position = "absolute";
  svg.style.visibility = "hidden";
  document.body.append(svg);

  const textElement = document.createElementNS("http://www.w3.org/2000/svg", "text");
  textElement.setAttribute("font-family", `'${fontFamily}'`);
  if (strictInk) {
    textElement.setAttribute("dominant-baseline", "text-top");
    textElement.setAttribute("text-anchor", textAnchor);
    if (rightToLeft) textElement.setAttribute("direction", "rtl");
  }
  textElement.style.whiteSpace = "pre";

  if (strokeWidth) {
    textElement.setAttribute("stroke-width", `${strokeWidth}`);
  }
  svg.append(textElement);

  let low = minFontSize;
  let high = Math.floor(maxFontSize);

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    fontSize = mid;

    const spacing = letterSpacing + letterSpacingEm * fontSize;
    textElement.setAttribute("letter-spacing", String(spacing));
    const lines = createWrappedLines({
      text,
      fontSize,
      fontFamily,
      maxWidth: Math.max(
        1,
        containerWidth -
          (strictInk ? 2 * wrappedTextInset(containerWidth, fontSize, strokeWidth || 0) : 0),
      ),
      lineHeight,
      maxLines,
      letterSpacing: spacing,
    });
    textElement.setAttribute("font-size", `${fontSize}px`);

    // 清空 SVG 中的 text 元素内容
    while (textElement.firstChild) {
      textElement.removeChild(textElement.firstChild);
    }

    // Strict mode positions the temporary tspan elements exactly as the
    // actual SVG renderer (including center/right anchors, blank line advance
    // and vertical alignment). A start-anchored union bbox is not equivalent.
    let currentY = 0;
    let totalHeight = 0;
    const lineBlockHeight = lines.reduce((sum, line) => sum + line.dy, 0);
    const offsetY =
      strictInk && verticalAlign !== "top" ? (containerHeight - lineBlockHeight) / 2 : 0;
    const inlinePadding = wrappedTextInset(containerWidth, fontSize, strokeWidth || 0);
    const lineX = !strictInk
      ? 0
      : textAlign === "center"
        ? containerWidth / 2
        : textAlign === "right"
          ? containerWidth - inlinePadding
          : inlinePadding;
    let lineIndex = 0;
    for (const line of lines) {
      const tspan = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
      tspan.setAttribute("x", String(lineX));
      tspan.setAttribute(
        "dy",
        `${strictInk && lineIndex === 0 ? offsetY + line.dy / 1.5 : line.dy}px`,
      );
      tspan.textContent = strictInk ? line.text || "." : line.text;
      if (strictInk && !line.text) tspan.style.visibility = "hidden";
      lineIndex++;
      textElement.append(tspan);

      currentY += line.dy;
    }

    // 测量总高度和宽度
    const textBBox = textElement.getBBox();
    const strokeOffset = strokeWidth || 0;
    const totalWidth =
      textBBox.width + (strokeOffset + (strictInk ? textFitInset(containerWidth) : 0)) * 2;
    totalHeight = (strictInk ? Math.max(currentY, textBBox.height) : currentY) + strokeOffset * 2;
    // Exact union of the measured anchored line positions, transformed like
    // the editor's authored skew around the paragraph's logical center.
    const tx = Math.tan((skewX * Math.PI) / 180);
    const ty = Math.tan((skewY * Math.PI) / 180);
    const points = [textBBox.x, textBBox.x + textBBox.width].flatMap((x) =>
      [textBBox.y, textBBox.y + textBBox.height].map((y) => {
        const px = x + y * tx;
        return { x: px, y: y + (px - containerWidth / 2) * ty };
      }),
    );
    const safety = Math.max(1, fontSize * 0.04);
    const inkFits =
      !strictInk ||
      (Math.min(...points.map((p) => p.x)) - strokeOffset >= safety &&
        Math.max(...points.map((p) => p.x)) + strokeOffset <= containerWidth - safety &&
        Math.min(...points.map((p) => p.y)) - strokeOffset >= safety &&
        Math.max(...points.map((p) => p.y)) + strokeOffset <= containerHeight - safety);
    if (
      (maxLines === undefined || lines.length <= maxLines) &&
      totalWidth <= containerWidth &&
      totalHeight <= containerHeight &&
      inkFits
    ) {
      low = mid + 1; // 字体过小，可以尝试更大
    } else {
      high = mid - 1; // 字体过大，需要减小
    }
  }

  // 最终字体大小
  fontSize = Math.max(0, high);

  // 移除临时创建的 SVG 元素
  svg.remove();

  return fontSize;
}
