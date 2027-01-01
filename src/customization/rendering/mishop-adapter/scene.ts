import type {
  AssetProvider,
  AssetSource,
  BaseLayer,
  GroupLayer,
  ImageLayer,
  Layer,
  Lighting as SceneLighting,
  Material as SceneMaterial,
  SceneDocument,
  Shadow,
  TextLayer,
  TextRun,
} from "render-lattice/core";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import {
  lighting,
  material,
  newMaterial,
  type Finish,
  type Lighting,
} from "@pod/utils/artwork/material";
import { getText, getLetterSpacing } from "@pod/utils/artwork/textLayerUtils";
import { curveCircle } from "@pod/utils/geometry";
import { textFitInset, wrappedTextInset } from "@pod/utils/artwork/text-sizing";
import { shadowPaint } from "@pod/utils/artwork/shadow";
import { loadFont } from "@pod/utils/text";
import { NeonLayer } from "@pod/layers/neon/NeonLayer";
import { neonMode, spectrumColors, spectrumGlows, spectrumPeriod } from "@pod/layers/neon/spectrum";
import {
  calendarHeartPath,
  describeCalendarScene,
  type CalendarScene,
} from "@pod/components/ArtworkCanvas/calendar-scene";
import { calculateTranslate } from "@pod/features/(admin)/artwork-editor/artwork-canvas/utils";
import { describeNativeImage, type NativeImageScene } from "./image-scene";
import { neutralLayerId, toMishopColorLayer, toMishopLayerBox } from "./geometry";

/** Application-authorized URLs never become public neutral scene properties.
 * Only the host provider can map opaque per-projection IDs to actual assets. */
export class MishopAssetProvider implements AssetProvider {
  private readonly urls = new Map<string, { url: string; kind: "image" | "font" }>();
  private readonly decoded = new Map<string, Promise<HTMLImageElement>>();
  private readonly ids = new Map<string, string>();
  private readonly dimensions = new Map<string, Promise<{ width: number; height: number }>>();
  constructor(private readonly imageLoader?: (url: string) => Promise<HTMLImageElement>) {}
  register(url: string, kind: "image" | "font" = "image") {
    const key = kind + ":" + url;
    let id = this.ids.get(key);
    if (!id) {
      id = `asset-${this.ids.size + 1}`;
      this.ids.set(key, id);
      this.urls.set(id, { url, kind });
    }
    return id;
  }
  async resolve(id: string): Promise<AssetSource> {
    const entry = this.urls.get(id);
    if (!entry) throw Error(`Unknown MiShop visual asset ${id}`);
    if (entry.kind === "image" && this.imageLoader) {
      const image = await this.loadDecoded(entry.url);
      return {
        url: image.currentSrc || image.src || entry.url,
        width: image.naturalWidth,
        height: image.naturalHeight,
      };
    }
    return { url: entry.url };
  }
  private loadDecoded(url: string) {
    let pending = this.decoded.get(url);
    if (!pending) {
      pending = this.imageLoader
        ? this.imageLoader(url)
        : (async () => {
            const image = new Image();
            image.src = url;
            await image.decode();
            return image;
          })();
      this.decoded.set(url, pending);
      pending.catch(() => this.decoded.delete(url));
    }
    return pending;
  }
  async imageSize(url: string) {
    let pending = this.dimensions.get(url);
    if (!pending) {
      pending = (async () => {
        const image = await this.loadDecoded(url);
        if (!image.naturalWidth || !image.naturalHeight)
          throw Error("Invalid visual asset dimensions");
        return { width: image.naturalWidth, height: image.naturalHeight };
      })();
      this.dimensions.set(url, pending);
      pending.catch(() => this.dimensions.delete(url));
    }
    return pending;
  }
}
export interface MishopProjectionOptions {
  editor?: boolean;
  cachedRect?: BoundingRect | null;
  layers?: IArtworkLayer[];
  light?: Lighting;
  hoverFinish?: Finish | "none" | null;
  sharedLayer?: IArtworkLayer;
  linkedCalendar?: IArtworkLayer;
  isActive?: boolean;
  borderedLayerId?: number;
  isApplyRenderToCanvas?: boolean;
  zoom?: number;
  loadImage?: (url: string) => Promise<HTMLImageElement>;
}
export function toSceneLighting(value?: Lighting): SceneLighting {
  const l = lighting(value);
  return { angle: l.angle, elevation: l.elevation, intensity: l.power };
}
export function toMaterial(value: ReturnType<typeof material>): SceneMaterial | undefined {
  if (!value) return;
  return {
    type: value.finish === "laser" ? "engrave" : value.finish,
    color: value.color,
    intensity: value.intensity,
    depth: value.depth,
    texture: value.texture,
    roughness: value.roughness,
    ...(value.lighting ? { lighting: toSceneLighting(value.lighting) } : {}),
  };
}
/** Library shadow accepts CSS Canvas blur; the old MiShop SVG stdDeviation is
 * half that value. World-coordinate offsets are resolved by business light. */
function toShadow(value: ReturnType<typeof shadowPaint> | undefined): Shadow | undefined {
  if (!value) return;
  return {
    color: value.floodColor ?? "black",
    blur: value.stdDeviation * 2,
    offsetX: value.dx,
    offsetY: value.dy,
    opacity: value.floodOpacity,
  };
}
function childId(base: BaseLayer, key: string) {
  return `${base.id}/${key}`;
}
function group(base: BaseLayer, layers: Layer[], mask?: GroupLayer["mask"]): GroupLayer {
  return { ...base, type: "group", layers, ...(mask ? { mask } : {}) };
}
function itemBox(
  base: BaseLayer,
  key: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rotation = 0,
): BaseLayer {
  return { id: childId(base, key), x, y, width, height, rotation };
}
/** All MiShop image-specific policies are resolved first: shared/photo/map,
 * buyer crop, shape, marker, image-text selection. Only generic image/group
 * geometry crosses into the engine. */
export async function toMishopImageScene(
  layer: IArtworkLayer,
  descriptor: NativeImageScene,
  assets: MishopAssetProvider,
): Promise<Layer> {
  const { rect } = descriptor;
  const base: BaseLayer = {
    id: neutralLayerId(layer),
    name: layer.title,
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    rotation: rect.angle,
    scaleX: descriptor.scaleX,
    scaleY: descriptor.scaleY,
    opacity: descriptor.opacity,
    shadow: toShadow(descriptor.shadow),
    visible: layer.visible,
    locked: !layer.selectable,
  };
  const items = await Promise.all(
    descriptor.items.map(async (item, index): Promise<Layer> => {
      const height =
        item.height ??
        (await assets.imageSize(item.url).then((size) => (item.width * size.height) / size.width));
      if (height === undefined) throw Error("Missing image height");
      const geometry = itemBox(base, `image-${index}`, item.x, item.y, item.width, height);
      const node: ImageLayer = {
        ...geometry,
        type: "image",
        assetId: assets.register(item.url),
        fit: "stretch",
      };
      if (!item.clip) return node;
      // Clip is in the parent coordinate system, not the decoded image's crop.
      const clipBox = itemBox(base, `clip-${index}`, 0, 0, item.clip.width, item.clip.height);
      return group(clipBox, [node], { shape: "rect" });
    }),
  );
  if (
    !descriptor.mask &&
    !descriptor.contentRect &&
    !descriptor.border &&
    items.length === 1 &&
    items[0].type === "image" &&
    items[0].x === 0 &&
    items[0].y === 0 &&
    items[0].width === base.width &&
    items[0].height === base.height
  )
    return { ...items[0], ...base };
  let children: Layer[] = items;
  if (descriptor.contentRect) {
    const p = descriptor.contentRect;
    children = [group(itemBox(base, "content", p.left, p.top, p.width, p.height, p.angle), items)];
  }
  if (descriptor.border) {
    const { width, height } = descriptor.border;
    children.push({
      ...itemBox(base, "border", 0, 0, width, height),
      type: "shape",
      shape: "rect",
      fill: "none",
      stroke: "#222",
      strokeWidth: 1,
      strokeDash: [4],
    });
  }
  const m = descriptor.mask,
    pad = m?.padded ? 0.5 : 0;
  const mask = m
    ? {
        ...(m.url ? { assetId: assets.register(m.url) } : { shape: "rect" as const }),
        rect: { left: -pad, top: -pad, width: m.width + 2 * pad, height: m.height + 2 * pad },
      }
    : undefined;
  return group(base, children, mask);
}
function colorRuns(text: string, fill: string): TextRun[] | undefined {
  if (!fill.includes(",")) return;
  const colors = fill.split(",");
  let i = 0;
  const glyphs =
    typeof Intl.Segmenter === "function"
      ? Array.from(
          new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
          (g) => g.segment,
        )
      : Array.from(text);
  return glyphs.map((glyph) => ({
    text: glyph,
    fill: colors[glyph === " " ? i % colors.length : i++ % colors.length],
  }));
}
/** Project authored text to an explicit neutral font, anchor, direction,
 * transform, line/curve and optional texture. No formatting/commerce fields
 * enter the library. Old coordinates rotate around the historical text anchor. */
export function toMishopTextLayer(
  layer: IArtworkLayer,
  assets: MishopAssetProvider,
  options: MishopProjectionOptions = {},
): TextLayer | undefined {
  const { tools, property } = layer,
    paragraph = layer.type === "paragraph",
    zoom = options.zoom ?? 1;
  const box = toMishopLayerBox(layer, options.cachedRect, !!options.editor, zoom);
  if (!box) return;
  const size = (tools.__fontSize ?? tools.fontSize ?? 0) * zoom;
  if (!(size > 0)) return;
  const { width, height } = box,
    align = tools.textAlign ?? "center",
    direction = paragraph && property.individuation_paragraph?.rightToLeft ? "rtl" : "ltr",
    text = getText(layer),
    fill = tools.fill ?? "transparent";
  const spacing =
    getLetterSpacing(
      paragraph ? { ...tools, fontSize: tools.__fontSize ?? tools.fontSize } : tools,
      !paragraph && property.base_text?.scaleOn && property.base_text.fixedWidth
        ? (options.editor ? zoom : 1) *
            (property.base_text.fixedWidth /
              (options.editor ? tools.width : (tools.__width ?? tools.width)))
        : zoom,
    ) ?? 0;
  const saved = material(tools.material),
    effect =
      paragraph || (options.editor && options.hoverFinish === "none")
        ? undefined
        : options.editor &&
            options.hoverFinish &&
            options.hoverFinish !== "none" &&
            options.hoverFinish !== saved?.finish
          ? newMaterial(options.hoverFinish)
          : saved;
  const curved = !paragraph && !!tools.curveEnable && !!tools.curveRadius;
  const sx = Math.tan(((!curved && tools.skewEnable ? (tools.skewX ?? 0) : 0) * Math.PI) / 180),
    sy = Math.tan(((!curved && tools.skewEnable ? (tools.skewY ?? 0) : 0) * Math.PI) / 180);
  const pivot = {
    x: paragraph ? width / 2 : align === "left" ? 0 : align === "right" ? width : width / 2,
    y: height / 2,
  };
  const inkX = paragraph ? 0 : (tools.textInkOffsetX ?? 0) * zoom;
  const strokeWidth = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * zoom : 0;
  const result: TextLayer = {
    ...box,
    type: "text",
    pivot,
    skewY: !curved && tools.skewEnable ? (tools.skewY ?? 0) : 0,
    text,
    fontFamily: tools.fontFamily || "Arial",
    ...(tools.fontUrl ? { fontAssetId: assets.register(tools.fontUrl, "font") } : {}),
    fontSize: size,
    fill: colorRuns(text, fill)?.[0]?.fill ?? fill,
    runs: colorRuns(text, fill),
    stroke: tools.strokeEnable ? (tools.stroke ?? "none") : "none",
    strokeWidth,
    align,
    direction,
    letterSpacing: spacing,
    lineHeight: tools.lineHeight || 1,
    ...(paragraph
      ? {
          wrap: true,
          manualWrap: !!property.individuation_paragraph?.inputLineLimit,
          autoFit: true,
          paragraphInset: wrappedTextInset(width, size, strokeWidth),
          paragraphAnchor: "advance",
          paragraphVerticalInset: Math.max(1, strokeWidth / 2 + 0.5),
          paragraphFitInset: Math.max(1, strokeWidth / 2 + 0.5),
          paragraphInsetPolicy: {
            minimum: textFitInset(width),
            fontRatio: 0.12,
            extra: strokeWidth,
          },
          paragraphFitTransform: [1, sy, sx, 1 + sx * sy, 0, (-width / 2) * sy],
          verticalAlign: property.base_paragraph?.verticalAlign === "top" ? "top" : "center",
          inkTransform: [1, 0, sx, 1, 0, 0],
        }
      : {
          wrap: false,
          autoFit: false,
          placement: { x: 0, baseline: "font-center", anchor: align },
          inkTransform: [1, 0, sx, 1, pivot.x + inkX, pivot.y - inkX * sy],
        }),
    material: toMaterial(effect),
    shadow: tools.shadowEnabled ? toShadow(shadowPaint(tools, options.light, 0, zoom)) : undefined,
  };
  if (curved) {
    const circle = curveCircle(
      tools.curveRadius!,
      (tools.fontSize ?? size) * zoom,
      align === "center",
    );
    result.curve = {
      radius: circle.radius,
      center: { x: 0, y: circle.centerY },
      startAngle: (circle.startAngle * 180) / Math.PI,
      sweep: 360,
      direction: circle.direction === 1 ? "clockwise" : "counterclockwise",
    };
    delete result.placement;
  }
  const background = paragraph ? property.base_paragraph : property.base_text;
  if (!effect && !curved && background?.backgroundEnabled && background.backgroundUrl)
    result.texture = {
      assetId: assets.register(background.backgroundUrl),
      fit: "cover",
      rect: { left: 0, top: 0, width, height },
    };
  return result;
}
/** Persisted neon IDs and animated swatches are a business choice; the
 * library owns all raster/SVG painting and deterministic color animation. */
function toMishopNeonLayer(
  layer: IArtworkLayer,
  assets: MishopAssetProvider,
  options: MishopProjectionOptions,
): TextLayer | undefined {
  const zoom = options.zoom ?? 1,
    tools = layer.tools,
    settings = layer.property.neon;
  if (!settings) return;
  const box = toMishopLayerBox(layer, options.cachedRect, false, zoom);
  const size = (tools.__fontSize ?? tools.fontSize ?? 0) * zoom;
  if (!box || !(size > 0)) return;
  const stroke = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * zoom : 0;
  const mode = neonMode(settings.colorCategory);
  const strokeColor =
    mode === "flow"
      ? "rgb(148,148,155)"
      : tools.stroke === "#ffffff"
        ? "rgb(246,246,246)"
        : (tools.stroke ?? "none");
  const fillColor = tools.fill ?? "none";
  const swatches = NeonLayer.Colors.filter((item) => item.id < 18 && item.color).map(
    (item) => item.color!,
  );
  return {
    ...box,
    type: "text",
    text: getText(layer),
    fontFamily: tools.fontFamily || "Arial",
    ...(tools.fontUrl ? { fontAssetId: assets.register(tools.fontUrl, "font") } : {}),
    fontSize: size,
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: stroke,
    align: tools.textAlign ?? "center",
    direction: layer.property.individuation_paragraph?.rightToLeft ? "rtl" : "ltr",
    wrap: true,
    autoFit: true,
    lineHeight: tools.lineHeight || 1,
    verticalAlign: layer.property.base_paragraph?.verticalAlign === "top" ? "top" : "center",
    paragraphInset: wrappedTextInset(box.width, size, stroke),
    paragraphVerticalInset: Math.max(1, stroke / 2 + 0.5),
    paragraphAnchor: "advance",
    neon: {
      color: strokeColor,
      strokeColor,
      fillColor,
      width: tools.strokeEnable ? (tools.strokeWidth ?? 1) * zoom : 1,
      mode: mode === "spectrum" || mode === "flow" ? "flow" : mode === "pulse" ? "pulse" : "static",
      pulseTarget: "glow",
      glows:
        mode === "spectrum"
          ? spectrumGlows.map((g) => ({ ...g, radius: g.radius * zoom }))
          : mode === "flow"
            ? []
            : [5, 10, 15].map((radius) => ({ radius: radius * zoom, opacity: 1 })),
      filterClip: mode === "spectrum" ? "none" : "ink-double",
      ...(mode === "pulse"
        ? {
            palette: NeonLayer.AnimatedColors.split(";"),
            colorPeriod: 6000,
            pulseValues: [1, 0, 1, 0, 1],
            pulsePeriod: 4000,
          }
        : {}),
      ...(mode === "flow"
        ? {
            palette: swatches,
            flowReference: "ink" as const,
            flowCycles: 2,
            flowPeriod: 1000,
            flowTarget: "fill" as const,
          }
        : {}),
      ...(mode === "spectrum"
        ? {
            palette: spectrumColors,
            flowReference: "box" as const,
            flowCycles: 1,
            flowPadding: 28 * zoom,
            flowPeriod: spectrumPeriod,
            flowTarget: "stroke" as const,
          }
        : {}),
    },
  };
}
/** Calendar is application content, not an engine layer kind. Generate ordinary
 * text/shape/image nodes from MiShop's exact locale, date and highlight policy. */
async function toCalendarGroup(
  layer: IArtworkLayer,
  assets: MishopAssetProvider,
  options: MishopProjectionOptions,
): Promise<GroupLayer> {
  const tools = layer.tools,
    zoom = options.zoom ?? 1;
  const origin = options.editor
    ? calculateTranslate(layer, options.cachedRect ?? null, zoom)
    : { translateX: tools.left, translateY: tools.top };
  const calendar = describeCalendarScene(layer, {
    mode: options.editor ? "editor" : "preview",
    property: (options.sharedLayer ?? layer).property,
    linkedCalendar: options.linkedCalendar,
    rect: options.cachedRect,
    zoom,
    left: origin.translateX,
    top: origin.translateY,
    angle: options.cachedRect?.angle ?? tools.angle,
    light: options.light,
  });
  return projectCalendarCommands(calendar, assets, {
    id: neutralLayerId(layer),
    name: layer.title,
    visible: layer.visible,
    locked: !layer.selectable,
  });
}
/** Calendar-specific command generation stays in MiShop, all pixels use
 * ordinary library text, image and path layers. */
export async function projectCalendarCommands(
  calendar: CalendarScene,
  assets: MishopAssetProvider,
  identity: Pick<BaseLayer, "id" | "name" | "visible" | "locked"> = { id: "calendar" },
): Promise<GroupLayer> {
  const base: BaseLayer = {
    ...identity,
    x: calendar.left + ((calendar.zoom - 1) * calendar.width) / 2,
    y: calendar.top + ((calendar.zoom - 1) * calendar.height) / 2,
    scaleX: calendar.zoom,
    scaleY: calendar.zoom,
    width: calendar.width,
    height: calendar.height,
    rotation: calendar.angle,
    shadow: toShadow(calendar.shadow),
  };
  if (calendar.fontUrl) await loadFont(calendar.fontFamily, calendar.fontUrl, true);
  const fontAssetId = calendar.fontUrl ? assets.register(calendar.fontUrl, "font") : undefined;
  const measure = document.createElement("canvas").getContext("2d")!;
  const children: Layer[] = calendar.commands.map((command, index) => {
    if (command.kind === "text") {
      const align =
        command.align === "middle" ? "center" : command.align === "end" ? "right" : "left";
      measure.font = `${command.bold ? "bold " : ""}${command.size}px ${JSON.stringify(calendar.fontFamily)}`;
      const shift =
        command.baseline === "middle" ? measure.measureText("x").actualBoundingBoxAscent / 2 : 0;
      const box = itemBox(
        base,
        `label-${index}`,
        command.x,
        command.y,
        Math.max(1, calendar.width),
        Math.max(1, command.size * 2),
      );
      const node: TextLayer = {
        ...box,
        type: "text",
        text: command.text,
        fontFamily: calendar.fontFamily,
        fontAssetId,
        fontSize: command.size,
        fontWeight: command.bold ? "bold" : "normal",
        fill: calendar.fill,
        stroke: calendar.stroke,
        strokeWidth: calendar.strokeWidth,
        autoFit: false,
        wrap: false,
        placement: { x: 0, baseline: shift, anchor: align },
        ...(command.whiteGlow
          ? { shadow: { color: "white", blur: 6, offsetX: 0, offsetY: 0 } }
          : {}),
      };
      return node;
    }
    if (command.kind === "heart")
      return {
        ...itemBox(base, `heart-${index}`, command.x, command.y, 1024, 1024),
        type: "shape",
        shape: "path",
        path: calendarHeartPath,
        fill: command.color ?? "black",
        pivot: { x: 0, y: 0 },
        scaleX: command.size / 1024,
        scaleY: command.size / 1024,
      };
    return {
      ...itemBox(base, `highlight-${index}`, command.x, command.y, command.size, command.size),
      type: "image",
      assetId: assets.register(command.url!),
      fit: "cover",
    };
  });
  return group(base, children);
}
export interface ProjectedLayer {
  layer?: Layer;
  unsupported?: string;
}
export async function projectMishopLayer(
  layer: IArtworkLayer,
  assets: MishopAssetProvider,
  options: MishopProjectionOptions = {},
): Promise<ProjectedLayer> {
  if (options.editor && !layer.visible) return {};
  switch (layer.type) {
    case "color":
      return {
        layer: toMishopColorLayer(layer, !!options.editor, options.cachedRect, options.zoom),
      };
    case "image": {
      if (
        options.isApplyRenderToCanvas &&
        layer.property.individuation_image?.renderToCanvas === false
      )
        return {};
      const descriptor = describeNativeImage(layer, {
        mode: options.editor ? "editor" : "preview",
        layers: options.layers,
        sharedLayer: options.sharedLayer,
        cachedRect: options.cachedRect,
        zoom: options.zoom,
        light: options.light,
        borderedLayerId: options.borderedLayerId,
      });
      return descriptor ? { layer: await toMishopImageScene(layer, descriptor, assets) } : {};
    }
    case "text":
    case "paragraph":
      return { layer: toMishopTextLayer(layer, assets, options) };
    case "calendar":
      return { layer: await toCalendarGroup(layer, assets, options) };
    case "neon":
      return { layer: toMishopNeonLayer(layer, assets, options) };
    // These application layers do not draw artwork pixels. Their selection,
    // dependency conditions, pricing and playback remain in MiShop.
    case "group":
    case "option":
    case "product":
    case "music":
      return {};
    default:
      return { unsupported: `Unmapped visual kind ${String(layer.type)}` };
  }
}
export async function projectMishopArtwork(
  artwork: Pick<IArtwork, "id" | "width" | "high" | "plan_config">,
  layers: IArtworkLayer[],
  options: MishopProjectionOptions = {},
) {
  const assets = new MishopAssetProvider(options.loadImage),
    visual: Layer[] = [],
    unsupported: { id: number; reason: string }[] = [];
  for (const layer of [...layers].sort((a, b) => a.index_layer - b.index_layer)) {
    if (!layer.visible) continue;
    const projected = await projectMishopLayer(layer, assets, {
      ...options,
      layers,
      light: options.light ?? artwork.plan_config?.materialLight,
    });
    if (projected.layer) visual.push(projected.layer);
    if (projected.unsupported) unsupported.push({ id: layer.id, reason: projected.unsupported });
  }
  const scene: SceneDocument = {
    version: 1,
    id: String(artwork.id),
    width: artwork.width,
    height: artwork.high,
    lighting: toSceneLighting(options.light ?? artwork.plan_config?.materialLight),
    layers: visual,
  };
  return { scene, assets, unsupported };
}
