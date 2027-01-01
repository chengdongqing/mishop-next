import type { IArtworkLayer } from "@pod/types/artwork";
import { getLetterSpacing, getText, getTextAnchor } from "@pod/utils/artwork/textLayerUtils";
import { layoutParagraph, type ParagraphLayout } from "@pod/utils/artwork/paragraph-layout";
import { wrappedTextInset } from "@pod/utils/artwork/text-sizing";

/** Values are in the surface's untransformed coordinate system, independent of
 * DOM/SVG. The exact same authored layer can choose either render backend. */
export type TextTextureGeometry = {
  width: number;
  height: number;
  left: number;
  top: number;
  angle: number;
  fontSize: number;
  fontFamily: string;
  zoom?: number;
};
export type TextTexture = {
  url: string;
  text: string;
  width: number;
  height: number;
  left: number;
  top: number;
  angle: number;
  font: string;
  size: number;
  spacing: number;
  anchor: CanvasTextAlign;
  direction: CanvasDirection;
  x: number;
  y: number;
  skewX: number;
  skewY: number;
  inkX: number;
  stroke: number;
  paragraph?: ParagraphLayout;
};
export type TextTexturePaint = ((ctx: CanvasRenderingContext2D) => void) & { dispose?: () => void };
type LoadImage = (url: string) => Promise<HTMLImageElement>;

/** Text and paragraph textures are both the image's alpha multiplied by the
 * glyph alpha. Use the same aspect-cover frame and measured text layout as the
 * SVG implementation; no vector rasterization or text outline is required. */
export function describeTextTexture(
  layer: IArtworkLayer,
  geometry: TextTextureGeometry,
): TextTexture | undefined {
  const { tools, property } = layer;
  const { width, height, left, top, angle, fontSize: size, fontFamily, zoom = 1 } = geometry;
  if (
    (layer.type !== "text" && layer.type !== "paragraph") ||
    (layer.type === "text" && tools.curveEnable) ||
    ![width, height, left, top, angle, size, zoom].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    size <= 0 ||
    zoom <= 0
  )
    return;
  const isParagraph = layer.type === "paragraph";
  const background = isParagraph ? property.base_paragraph : property.base_text;
  if (!background?.backgroundEnabled || !background.backgroundUrl) return;
  const text = getText(layer);
  const align = tools.textAlign ?? "center";
  const stroke = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * zoom : 0;
  const direction = isParagraph && property.individuation_paragraph?.rightToLeft ? "rtl" : "ltr";
  const spacing =
    getLetterSpacing(
      isParagraph ? { ...tools, fontSize: tools.__fontSize ?? tools.fontSize } : tools,
      !isParagraph && property.base_text?.scaleOn && property.base_text?.fixedWidth
        ? property.base_text.fixedWidth / (tools.__width ?? tools.width)
        : zoom,
    ) || 0;
  const anchor = getTextAnchor(layer);
  return {
    url: background.backgroundUrl,
    text,
    width,
    height,
    left,
    top,
    angle,
    font: `${size}px ${fontFamily}`,
    size,
    spacing,
    direction,
    anchor: anchor === "middle" ? "center" : anchor === "end" ? "end" : "start",
    x: isParagraph ? 0 : align === "center" ? -width / 2 : align === "left" ? 0 : -width,
    y: isParagraph ? 0 : -height / 2,
    skewX: !isParagraph && tools.skewEnable ? (tools.skewX ?? 0) : 0,
    skewY: !isParagraph && tools.skewEnable ? (tools.skewY ?? 0) : 0,
    inkX: isParagraph ? 0 : (tools.textInkOffsetX ?? 0) * zoom,
    stroke,
    paragraph: isParagraph
      ? {
          text,
          width,
          height,
          inset: wrappedTextInset(width, size, stroke),
          lineHeight: tools.lineHeight || 1,
          manual: !!property.individuation_paragraph?.inputLineLimit,
          top: property.base_paragraph?.verticalAlign === "top",
          align,
          skewX: tools.skewEnable ? tools.skewX : 0,
          skewY: tools.skewEnable ? tools.skewY : 0,
        }
      : undefined,
  };
}
function decode(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}
const rad = (deg: number) => (deg * Math.PI) / 180;

// All live surfaces share a small pixel-budgeted LRU. Edits discard old
// commands; the bounded cache avoids retaining their backing stores forever.
const localBudget = 8_000_000;
const localMasks = new Map<object, HTMLCanvasElement>();
let localPixels = 0;
function releaseMask(key: object) {
  const surface = localMasks.get(key);
  if (!surface) return;
  localPixels -= surface.width * surface.height;
  localMasks.delete(key);
  surface.width = surface.height = 0;
}
function localMask(key: object, width: number, height: number) {
  const old = localMasks.get(key);
  if (old?.width === width && old.height === height) {
    localMasks.delete(key);
    localMasks.set(key, old);
    return { surface: old, redraw: false };
  }
  releaseMask(key);
  const pixels = width * height;
  while (localMasks.size && (localPixels + pixels > localBudget || localMasks.size >= 32))
    releaseMask(localMasks.keys().next().value!);
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  localMasks.set(key, surface);
  localPixels += pixels;
  return { surface, redraw: true };
}

/** Draw the masked image (including alpha) into a tightly bounded scratch
 * surface, then paint it in the same order as ordinary glyphs/outline. The
 * caller paints the base text first; texture fills must never erase its shadow
 * or cover outline outside the glyph. Bitmap work is cached across frames. */
export async function prepareTextTexture(
  desc: TextTexture,
  loadImage: LoadImage = decode,
): Promise<TextTexturePaint> {
  const image = await loadImage(desc.url);
  const iw = image.naturalWidth,
    ih = image.naturalHeight;
  if (!iw || !ih) return () => {};
  const key = {};
  const paint: TextTexturePaint = (ctx) => {
    const transform = ctx.getTransform();
    const { width, height, x, y } = desc;
    // Supersample the local mask before transforming it; a rotated mask
    // should not be noticeably blurrier than vector text.
    const ratio = Math.min(
      (desc.angle || desc.skewX || desc.skewY ? 2 : 1) *
        Math.max(0.01, Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d)),
      4096 / Math.max(width, height),
      Math.sqrt(4_000_000 / (width * height)),
    );
    const pixelWidth = Math.max(1, Math.ceil(width * ratio));
    const pixelHeight = Math.max(1, Math.ceil(height * ratio));
    const { surface, redraw } = localMask(key, pixelWidth, pixelHeight);
    if (redraw) {
      const scratch = surface.getContext("2d");
      if (!scratch) {
        releaseMask(key);
        return;
      }
      const sx = pixelWidth / width,
        sy = pixelHeight / height;
      scratch.setTransform(sx, 0, 0, sy, -x * sx, -y * sy);
      scratch.globalCompositeOperation = "source-over";
      scratch.fillStyle = "white";
      scratch.font = desc.font;
      scratch.direction = desc.direction;
      scratch.textAlign = desc.anchor;
      scratch.textBaseline = "alphabetic";
      if ("letterSpacing" in scratch) scratch.letterSpacing = `${desc.spacing}px`;
      scratch.save();
      // Render the complete text run in one operation to preserve shaping and
      // bidirectional text, including Arabic/Indic ligatures and emoji.
      if (desc.paragraph) {
        const layout = layoutParagraph(scratch, desc.paragraph, {
          font: desc.font,
          size: desc.size,
          spacing: desc.spacing,
          direction: desc.direction === "rtl" ? "rtl" : "ltr",
          stroke: desc.stroke,
        });
        scratch.font = layout.font;
        if ("letterSpacing" in scratch) scratch.letterSpacing = `${layout.spacing}px`;
        for (const line of layout.lines) scratch.fillText(line.text, line.x, line.y);
      } else {
        const metrics = scratch.measureText("Mg");
        const ascent = metrics.fontBoundingBoxAscent ?? desc.size * 0.8;
        const descent = metrics.fontBoundingBoxDescent ?? desc.size * 0.2;
        scratch.translate(desc.inkX, -desc.inkX * Math.tan(rad(desc.skewY)));
        scratch.transform(1, 0, Math.tan(rad(desc.skewX)), 1, 0, 0);
        scratch.fillText(desc.text, 0, (ascent - descent) / 2);
      }
      scratch.restore();
      // The image is centered, aspect-cover. `source-in` retains texture only
      // where the glyph mask is nontransparent, including its antialiased edge.
      scratch.globalCompositeOperation = "source-in";
      const cover = Math.max(width / iw, height / ih);
      const dw = iw * cover,
        dh = ih * cover;
      scratch.drawImage(image, x + (width - dw) / 2, y + (height - dh) / 2, dw, dh);
      scratch.globalCompositeOperation = "source-over";
    }
    ctx.save();
    ctx.translate(desc.left, desc.top);
    if (desc.paragraph) ctx.translate(width / 2, height / 2);
    ctx.rotate(rad(desc.angle));
    if (desc.paragraph) ctx.translate(-width / 2, -height / 2);
    else ctx.transform(1, Math.tan(rad(desc.skewY)), 0, 1, 0, 0);
    ctx.drawImage(surface, x, y, width, height);
    ctx.restore();
  };
  paint.dispose = () => releaseMask(key);
  return paint;
}
