"use client";
import { useEffect, useLayoutEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { useHTMLControls } from "@pod/features/(admin)/artwork-editor/engine-control";
import LayerControl from "./layer-control";
import { useArtworkMaterial2D } from "@/contexts/artwork-engine";
import { CanvasContext } from "@pod/components/ArtworkCanvas/interaction";
import { ModelCanvasInteraction } from "./model-canvas-interaction";
import type { AlignmentGuide } from "@pod/components/EditorWorkspace/smart-guide-geometry";
import { paintEditorGrid } from "@pod/components/EditorWorkspace/editor-grid-paint";
import { paintCanvasFrame, watchFrames } from "@pod/components/ArtworkCanvas/frames";
import type { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import type { BoundingRect, Position, Size } from "@pod/types/common";
import { modelArtworkSourceId } from "./campaign-source";
import { NativePerspectivePainter } from "@/modules/customization/native-mockup-perspective-paint";

export interface ModelCompositionProps {
  imageUrl?: string;
  imageSize: Size;
  backgroundColor?: string;
  layers: ICampaignLayer[];
  currentLayerId: number | null;
  previewArtwork: boolean;
  cachedRect: BoundingRect | null;
  cachedMask: Position | null;
  cachedPerspective: IPerspectiveTransform | null;
  controls?: ReactNode;
  zoom?: number;
  showGrid?: boolean;
  smartGuides?: boolean;
  guides?: AlignmentGuide[];
  onSelect?: (id: number) => void;
}
type Source = HTMLImageElement | HTMLCanvasElement;
function sourceSize(source: Source) {
  return source instanceof HTMLImageElement
    ? { width: source.naturalWidth, height: source.naturalHeight }
    : source;
}
function paintImage(
  ctx: CanvasRenderingContext2D,
  source: Source,
  w: number,
  h: number,
  stretch = false,
) {
  const dimensions = sourceSize(source);
  if (!dimensions.width || !dimensions.height) return;
  const ratio = Math.min(w / dimensions.width, h / dimensions.height);
  const width = stretch ? w : dimensions.width * ratio,
    height = stretch ? h : dimensions.height * ratio;
  ctx.drawImage(source, (w - width) / 2, (h - height) / 2, width, height);
}
function artworkSource(id: number): HTMLCanvasElement | undefined {
  const element = document.getElementById(modelArtworkSourceId(id));
  if (element instanceof HTMLCanvasElement && element.dataset.ready) return element;
}
function drawContent(
  ctx: CanvasRenderingContext2D,
  layer: ICampaignLayer,
  rect: BoundingRect,
  mask: Position | undefined,
  preview: boolean,
  image?: Source,
  viewZoom = 1,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, rect.width, rect.height);
  ctx.clip();
  if (mask) {
    ctx.beginPath();
    ctx.rect(mask.left, mask.top, mask.width, mask.height);
    ctx.clip();
  }
  if (layer.mask_enabled || (layer.type === "print" && !preview)) {
    ctx.fillStyle = layer.mask_enabled ? "rgba(76,194,73,.5)" : "rgba(13,38,143,.5)";
    ctx.fillRect(0, 0, rect.width, rect.height);
  }
  if (layer.type === "print" && !preview) {
    ctx.fillStyle = "#fff";
    ctx.font = `500 ${Math.max(rect.width * 0.08, 12 / viewZoom)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(layer.title, rect.width / 2, rect.height / 2);
  } else if (image) paintImage(ctx, image, rect.width, rect.height);
  ctx.restore();
}
class ModelPainter {
  private local?: HTMLCanvasElement;
  private perspective?: NativePerspectivePainter;
  private force2D = false;
  setForce2D(value: boolean) {
    this.force2D = value;
    this.perspective?.setForce2D(value);
  }
  paint(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    props: ModelCompositionProps,
    images: Map<string, HTMLImageElement>,
  ) {
    const {
      imageSize,
      layers,
      currentLayerId,
      previewArtwork,
      cachedRect,
      cachedMask,
      cachedPerspective,
    } = props;
    if (!(imageSize.width > 0 && imageSize.height > 0)) return;
    ctx.save();
    ctx.scale(w / imageSize.width, h / imageSize.height);
    if (props.backgroundColor) {
      ctx.fillStyle = props.backgroundColor;
      ctx.fillRect(0, 0, imageSize.width, imageSize.height);
    }
    const background = props.imageUrl && images.get(props.imageUrl);
    if (background) paintImage(ctx, background, imageSize.width, imageSize.height, true);
    // Match the original model layer stacking: first item on top, selected
    // layer raised above the remaining stack while editing.
    const ordered = [...layers].reverse().filter((l) => l.id !== currentLayerId);
    const active = layers.find((l) => l.id === currentLayerId);
    if (active) ordered.push(active);
    for (const layer of ordered) {
      const opacity = layer.opacity ?? 1;
      if (!layer.visible || opacity <= 0) continue;
      const selected = layer.id === currentLayerId;
      const rect = selected && cachedRect ? cachedRect : layer.rect;
      if (!(rect.width > 0 && rect.height > 0)) continue;
      const mask = layer.mask_enabled
        ? selected && cachedMask
          ? cachedMask
          : (layer.mask_position ?? { left: 0, top: 0, width: rect.width, height: rect.height })
        : undefined;
      const perspective = layer.perspective_enabled
        ? selected && cachedPerspective
          ? cachedPerspective
          : layer.perspective_transform
        : undefined;
      const image = layer.url
        ? images.get(layer.url)
        : layer.artwork_id
          ? artworkSource(layer.artwork_id)
          : undefined;
      ctx.save();
      try {
        ctx.globalAlpha = opacity;
        ctx.translate(rect.left + rect.width / 2, rect.top + rect.height / 2);
        ctx.rotate((rect.angle * Math.PI) / 180);
        ctx.translate(-rect.width / 2, -rect.height / 2);
        const needsTexture =
          !!perspective || (opacity < 1 && (!!mask || (layer.type === "print" && !previewArtwork)));
        if (!needsTexture) {
          drawContent(ctx, layer, rect, mask, previewArtwork, image, w / imageSize.width);
          continue;
        }
        const matrix = ctx.getTransform();
        const scale = Math.min(
          Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)),
          4096 / Math.max(rect.width, rect.height),
          Math.sqrt(4_000_000 / (rect.width * rect.height)),
        );
        const local = (this.local ??= document.createElement("canvas"));
        const lw = Math.max(1, Math.ceil(rect.width * scale)),
          lh = Math.max(1, Math.ceil(rect.height * scale));
        if (local.width !== lw) local.width = lw;
        if (local.height !== lh) local.height = lh;
        const localCtx = local.getContext("2d")!;
        localCtx.resetTransform();
        localCtx.clearRect(0, 0, lw, lh);
        localCtx.setTransform(lw / rect.width, 0, 0, lh / rect.height, 0, 0);
        drawContent(localCtx, layer, rect, mask, previewArtwork, image, w / imageSize.width);
        if (perspective) {
          try {
            const raster = (this.perspective ??= new NativePerspectivePainter(this.force2D)).draw(
              local,
              perspective,
              rect.width,
              rect.height,
              scale,
            );
            ctx.drawImage(raster.canvas, raster.left, raster.top, raster.width, raster.height);
          } catch {
            // Invalid transient quad never blanks the entire model.
            ctx.drawImage(local, 0, 0, rect.width, rect.height);
          }
        } else ctx.drawImage(local, 0, 0, rect.width, rect.height);
      } finally {
        ctx.restore();
      }
    }
    ctx.restore();
  }
  dispose() {
    if (this.local) this.local.width = this.local.height = 0;
    this.local = undefined;
    this.perspective?.dispose();
    this.perspective = undefined;
  }
}
function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  props: ModelCompositionProps,
  zoom: number,
) {
  const theme = getComputedStyle(ctx.canvas);
  ctx.lineWidth = 1;
  if (props.showGrid) paintEditorGrid(ctx, w, h);
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  if (props.smartGuides) {
    ctx.strokeStyle = theme.getPropertyValue("--editor-guide-color").trim() || "#ff4f86";
    for (const guide of props.guides ?? []) {
      ctx.beginPath();
      ctx.moveTo(
        (guide.axis === "x" ? guide.position : guide.start) * zoom,
        (guide.axis === "y" ? guide.position : guide.start) * zoom,
      );
      ctx.lineTo(
        (guide.axis === "x" ? guide.position : guide.end) * zoom,
        (guide.axis === "y" ? guide.position : guide.end) * zoom,
      );
      ctx.stroke();
    }
  }
}
/** The single displayed canvas paints the model, grid, guides and controls.
 * Its padded area permits handles beyond the artboard, and native hit tests
 * drive the same editing/undo callbacks without transparent DOM hit regions. */
export function ModelCompositionCanvas(props: ModelCompositionProps) {
  "use no memo";
  const htmlControls = useHTMLControls();
  const force2D = useArtworkMaterial2D();
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  const images = useRef(new Map<string, HTMLImageElement>());
  const painter = useRef<ModelPainter>(new ModelPainter());
  const [interaction] = useState(() => new ModelCanvasInteraction());
  const activeLayer = props.layers.find((layer) => layer.id === props.currentLayerId);
  const pad = interaction.padding;
  const frame = useRef(0);
  const artKey = JSON.stringify(
    [
      ...new Set(
        props.layers.flatMap((l) =>
          l.type === "print" && !l.url && l.artwork_id ? [modelArtworkSourceId(l.artwork_id)] : [],
        ),
      ),
    ].sort(),
  );
  const urlKey = JSON.stringify(
    [
      ...new Set(
        [props.imageUrl, ...props.layers.map((l) => l.url)].filter((url): url is string => !!url),
      ),
    ].sort((a, b) => a.localeCompare(b)),
  );
  const paintFrame = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const props = current.current;
      const width = w - 2 * pad,
        height = h - 2 * pad;
      if (!(width > 0 && height > 0 && props.imageSize.width > 0 && props.imageSize.height > 0))
        return;
      const zoom = width / props.imageSize.width;
      interaction.scale = zoom;
      ctx.save();
      ctx.translate(pad, pad);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      painter.current.paint(ctx, width, height, props, images.current);
      drawGrid(ctx, width, height, props, zoom);
      ctx.restore();
      ctx.save();
      ctx.scale(zoom, height / props.imageSize.height);
      interaction.draw(ctx);
      ctx.restore();
      ctx.restore();
    },
    [interaction, pad],
  );
  const redraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const canvas = ref.current,
        ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      paintCanvasFrame(canvas, ctx, paintFrame, interaction);
    });
  }, [paintFrame, interaction]);
  useLayoutEffect(() => {
    current.current = props;
    painter.current.setForce2D(force2D);
    const active = props.layers.find((x) => x.id === props.currentLayerId);
    const ordered = props.layers.filter((x) => x.id !== props.currentLayerId);
    if (active) ordered.unshift(active);
    interaction.setModelLayers(
      ordered
        .filter((x) => x.visible)
        .map((layer) => ({
          id: layer.id,
          rect:
            layer.id === props.currentLayerId && props.cachedRect ? props.cachedRect : layer.rect,
          perspective: layer.perspective_enabled
            ? layer.id === props.currentLayerId && props.cachedPerspective
              ? props.cachedPerspective
              : layer.perspective_transform
            : undefined,
          select: () => current.current.onSelect?.(layer.id),
        })),
    );
    redraw();
  });
  useEffect(() => {
    const urls = JSON.parse(urlKey) as string[];
    let alive = true;
    for (const key of images.current.keys()) if (!urls.includes(key)) images.current.delete(key);
    for (const url of urls) {
      if (images.current.has(url)) continue;
      const image = new Image();
      image.onload = () => {
        if (alive) {
          images.current.set(url, image);
          redraw();
        }
      };
      image.src = url;
    }
    return () => {
      alive = false;
    };
  }, [urlKey, redraw]);
  useLayoutEffect(() => {
    if (ref.current)
      return watchFrames(ref.current, JSON.parse(artKey) as string[], paintFrame, interaction);
  }, [artKey, paintFrame, interaction]);
  useLayoutEffect(() => {
    interaction.invalidate = redraw;
    if (ref.current) return interaction.bind(ref.current);
  }, [interaction, redraw]);
  useLayoutEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      // StrictMode/Fast Refresh replay effects without discarding refs.
      // A cancelled request must not keep the redraw queue permanently busy.
      frame.current = 0;
      painter.current.dispose();
    },
    [],
  );
  return (
    <>
      <canvas
        ref={ref}
        role="img"
        aria-label="Model preview"
        tabIndex={0}
        data-model-composition-canvas
        style={{
          display: "block",
          position: "absolute",
          left: -pad,
          top: -pad,
          width: `calc(100% + ${pad * 2}px)`,
          height: `calc(100% + ${pad * 2}px)`,
          touchAction: "none",
          outline: "none",
        }}
      />
      {/* Only control registration changes. The canvas keeps its model hit targets. */}
      <CanvasContext.Provider value={htmlControls ? null : interaction}>
        {props.controls ??
          (activeLayer?.visible && (
            <LayerControl
              key={activeLayer.id}
              layer={activeLayer}
              zoom={props.zoom ?? interaction.scale}
            />
          ))}
      </CanvasContext.Provider>
    </>
  );
}
