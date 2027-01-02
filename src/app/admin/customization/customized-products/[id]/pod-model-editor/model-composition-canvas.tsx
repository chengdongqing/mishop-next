"use client";
import { mockupSampleCrop } from "@/modules/customization/mockup-sample";
import { compositeSourceSize } from "render-lattice/canvas";
import { useEffect, useLayoutEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { useHTMLControls } from "@pod/features/(admin)/artwork-editor/engine-control";
import { useEditorControlMode } from "@/contexts/artwork-engine";
import {
  releaseViewportPresentation,
  StaticLayerRasterCache,
  TranslationRasterCache,
  CompositePainter,
  type CompositeLayer,
} from "render-lattice/canvas";
import { CanvasControlOverlay } from "@pod/components/ArtworkCanvas/CanvasControlOverlay";
import LayerControl from "./layer-control";
import { useArtworkMaterial2D } from "@/contexts/artwork-engine";
import { CanvasContext } from "@pod/components/ArtworkCanvas/interaction";
import type { LayerPaint } from "@pod/components/ArtworkCanvas/paint";
import { ModelCanvasInteraction } from "./model-canvas-interaction";
import type { AlignmentGuide } from "render-lattice/core";
import { paintEditorGrid } from "@pod/components/EditorWorkspace/editor-grid-paint";
import {
  artworkFrameRevision,
  paintCanvasFrame,
  watchFrames,
} from "@pod/components/ArtworkCanvas/frames";
import type { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import type { BoundingRect, Position, Size } from "@pod/types/common";
import { modelArtworkSourceId } from "./campaign-source";
import { nativeMockupArtworkFrame } from "@/modules/customization/native-mockup-composite";
import { modelLayerPresentation, resizeModelPerspective } from "./model-layer-presentation";

export interface ModelCompositionProps {
  imageUrl?: string;
  imageSize: Size;
  backgroundColor?: string;
  layers: ICampaignLayer[];
  unavailableArtworkIds?: readonly number[];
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
/** Editor-only decoration and authored business state mapped to the same
 * native compositor used by preview/export. Nothing here paints pixels. */
function modelCompositeLayers(
  props: ModelCompositionProps,
  images: Map<string, HTMLImageElement>,
  viewZoom: number,
): CompositeLayer[] {
  const {
    imageSize,
    layers,
    currentLayerId,
    previewArtwork,
    cachedRect,
    cachedMask,
    cachedPerspective,
  } = props;
  const result: CompositeLayer[] = [
    {
      x: 0,
      y: 0,
      width: imageSize.width,
      height: imageSize.height,
      fit: "stretch",
      source: props.imageUrl ? images.get(props.imageUrl) : undefined,
      overlay: props.backgroundColor ? { fill: props.backgroundColor } : undefined,
    },
  ];
  // MiShop stores the front layer first; active editing raises that layer.
  const ordered = [...layers].reverse().filter((l) => l.id !== currentLayerId);
  const active = layers.find((l) => l.id === currentLayerId);
  if (active) ordered.push(active);
  for (const layer of ordered) {
    if (!layer.visible || (layer.opacity ?? 1) <= 0) continue;
    const selected = layer.id === currentLayerId;
    const presentation = modelLayerPresentation(
      layer,
      selected ? { rect: cachedRect, mask: cachedMask, perspective: cachedPerspective } : {},
      previewArtwork,
      viewZoom,
      props.unavailableArtworkIds,
    );
    const { rect, mask, perspective, overlay } = presentation;
    if (!(rect.width > 0 && rect.height > 0)) continue;
    const frame = presentation.source;
    const source =
      frame?.kind === "image"
        ? images.get(frame.url)
        : frame?.kind === "artwork"
          ? nativeMockupArtworkFrame(modelArtworkSourceId(frame.id))
          : undefined;
    result.push({
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
      rotation: rect.angle,
      opacity: layer.opacity ?? 1,
      fit: "contain",
      source,
      crop: source
        ? mockupSampleCrop(presentation.sampleRegion, compositeSourceSize(source))
        : undefined,
      cacheKey: String(layer.id),
      sourceRevision:
        source instanceof HTMLCanvasElement ? artworkFrameRevision(source) : undefined,
      mask,
      perspective,
      overlay,
    });
  }
  return result;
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
  const controlMode = useEditorControlMode();
  const force2D = useArtworkMaterial2D();
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  const images = useRef(new Map<string, HTMLImageElement>());
  const failedImages = useRef(new Set<string>());
  const painter = useRef<CompositePainter | null>(null);
  const movingRaster = useRef(new TranslationRasterCache());
  const movingPlan = useRef<{
    source: CanvasImageSource;
    signature: string;
    command: LayerPaint;
  } | null>(null);
  const staticRaster = useRef<StaticLayerRasterCache | null>(null);
  const staticPlan = useRef<{
    signature: string;
    sources: (CanvasImageSource | undefined)[];
    command: LayerPaint;
  } | null>(null);
  const force2DRef = useRef(force2D);
  const [interaction] = useState(() => new ModelCanvasInteraction());
  const activeLayer = props.layers.find((layer) => layer.id === props.currentLayerId);
  const pad = interaction.padding;
  const frame = useRef(0);
  const artKey = JSON.stringify(
    [
      ...new Set(
        props.layers.flatMap((l) =>
          l.type === "print" && l.artwork_id ? [modelArtworkSourceId(l.artwork_id)] : [],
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
      ctx.save();
      try {
        ctx.scale(width / props.imageSize.width, height / props.imageSize.height);
        const composite = (painter.current ??= new CompositePainter(
          ctx.canvas.ownerDocument,
          force2DRef.current,
        ));
        const layers = modelCompositeLayers(props, images.current, zoom);
        // The app raises the selected layer to the front. Cache the static
        // model/background as one screen-resolution viewport composite, then
        // place the retained selected local perspective separately.
        const active =
          props.currentLayerId !== null && layers.at(-1)?.cacheKey === String(props.currentLayerId)
            ? layers.pop()
            : undefined;
        const sources = layers.map((layer) => layer.source);
        const signature = JSON.stringify([
          force2DRef.current,
          layers.map(({ source: _source, ...geometry }) => geometry),
        ]);
        if (
          !staticPlan.current ||
          staticPlan.current.signature !== signature ||
          staticPlan.current.sources.length !== sources.length ||
          staticPlan.current.sources.some((source, index) => source !== sources[index])
        ) {
          const snapshot = layers;
          staticPlan.current = {
            signature,
            sources,
            command: {
              animated: false,
              draw(target) {
                composite.draw(target, snapshot, {
                  invalidPerspective: "flat",
                  retainRasters: true,
                });
              },
            },
          };
        }
        const cache = (staticRaster.current ??= new StaticLayerRasterCache());
        const command = staticPlan.current.command;
        cache.retain(new Set([command]));
        // A scrolling viewport changes the raster key on every tile crossing.
        // Only allocate and copy a full DPR background on a second use (drag).
        cache.draw(ctx, command, false);
        // Only reuse a translated tile during the gesture. The settled frame
        // samples the original again, including fractional final positions.
        const original = props.cachedRect
          ? props.layers.find((layer) => layer.id === props.currentLayerId)?.rect
          : undefined;
        if (
          active?.source &&
          original &&
          !active.perspective &&
          active.width === original.width &&
          active.height === original.height &&
          active.rotation === original.angle
        ) {
          const { x, y, source, ...geometry } = active;
          const signature = JSON.stringify(geometry);
          if (movingPlan.current?.source !== source || movingPlan.current.signature !== signature) {
            movingRaster.current.clear();
            const local = { ...active, x: 0, y: 0 };
            movingPlan.current = {
              source,
              signature,
              command: {
                animated: false,
                draw(target) {
                  composite.draw(target, [local], {
                    invalidPerspective: "flat",
                    retainRasters: true,
                  });
                },
              },
            };
          }
          ctx.translate(x, y);
          movingRaster.current.draw(ctx, movingPlan.current.command, window.devicePixelRatio || 1);
        } else {
          movingRaster.current.clear();
          movingPlan.current = null;
          if (active)
            composite.draw(ctx, [active], { invalidPerspective: "flat", retainRasters: true });
        }
      } finally {
        ctx.restore();
      }
      drawGrid(ctx, width, height, props, zoom);
      ctx.restore();
      ctx.save();
      ctx.scale(zoom, height / props.imageSize.height);
      interaction.drawInline(ctx);
      ctx.restore();
      ctx.restore();
      // The transition must not reveal a partial frame while newly mounted
      // image/reference sources are still decoding.
      const loaded = (url: string) => images.current.has(url) || failedImages.current.has(url);
      const ready =
        (!props.imageUrl || loaded(props.imageUrl)) &&
        props.layers.every((layer) => {
          if (!layer.visible || (layer.opacity ?? 1) <= 0) return true;
          const source = modelLayerPresentation(
            layer,
            {},
            props.previewArtwork,
            zoom,
            props.unavailableArtworkIds,
          ).source;
          return (
            !source ||
            (source.kind === "image"
              ? loaded(source.url)
              : !!nativeMockupArtworkFrame(modelArtworkSourceId(source.id)))
          );
        });
      if (ready && ref.current) ref.current.dataset.ready = "true";
    },
    [interaction, pad],
  );
  const paintZoomPreview = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
      const composite = (painter.current ??= new CompositePainter(
        ctx.canvas.ownerDocument,
        force2DRef.current,
      ));
      composite.draw(
        ctx,
        modelCompositeLayers(current.current, images.current, interaction.scale),
        {
          invalidPerspective: "flat",
        },
      );
    },
    [interaction],
  );
  const redraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const canvas = ref.current,
        ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      paintCanvasFrame(canvas, ctx, paintFrame, interaction, paintZoomPreview);
    });
  }, [paintFrame, interaction, paintZoomPreview]);
  useLayoutEffect(() => {
    current.current = props;
    force2DRef.current = force2D;
    painter.current?.setForce2D(force2D);
    const active = props.layers.find((x) => x.id === props.currentLayerId);
    const ordered = props.layers.filter((x) => x.id !== props.currentLayerId);
    if (active) ordered.unshift(active);
    interaction.setModelLayers(
      ordered
        .filter((x) => x.visible)
        .map((layer) => ({
          id: layer.id,
          rect:
            layer.sample_editing?.rect ??
            (layer.id === props.currentLayerId && props.cachedRect ? props.cachedRect : layer.rect),
          perspective:
            !layer.sample_editing && layer.perspective_enabled
              ? layer.id === props.currentLayerId
                ? (props.cachedPerspective ??
                  resizeModelPerspective(
                    layer.perspective_transform,
                    layer.rect,
                    props.cachedRect ?? layer.rect,
                  ))
                : layer.perspective_transform
              : undefined,
          select: () => current.current.onSelect?.(layer.id),
        })),
    );
    redraw();
  });
  const hasPerspective = props.layers.some((layer) => layer.perspective_enabled);
  useEffect(() => {
    if (force2D || !hasPerspective || !ref.current) return;
    let alive = true;
    const composite = (painter.current ??= new CompositePainter(ref.current.ownerDocument));
    void composite.prepareGPU().then((ready) => {
      if (!alive || !ready) return;
      staticPlan.current = null;
      staticRaster.current?.clear();
      redraw();
    });
    return () => {
      alive = false;
    };
  }, [force2D, hasPerspective, redraw]);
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
      image.onerror = () => {
        if (alive) {
          failedImages.current.add(url);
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
      return watchFrames(
        ref.current,
        JSON.parse(artKey) as string[],
        paintFrame,
        interaction,
        paintZoomPreview,
      );
  }, [artKey, paintFrame, interaction, paintZoomPreview]);
  useLayoutEffect(() => {
    interaction.invalidate = redraw;
    if (ref.current) return interaction.bind(ref.current);
  }, [interaction, redraw]);
  useLayoutEffect(() => {
    const canvas = ref.current;
    return () => {
      if (canvas) releaseViewportPresentation(canvas);
      cancelAnimationFrame(frame.current);
      // StrictMode/Fast Refresh replay effects without discarding refs.
      // A cancelled request must not keep the redraw queue permanently busy.
      frame.current = 0;
      staticRaster.current?.clear();
      movingRaster.current.clear();
      movingPlan.current = null;
      staticRaster.current = null;
      staticPlan.current = null;
      painter.current?.dispose();
      painter.current = null;
    };
  }, []);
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
      {controlMode === "canvas-overlay" && (
        <CanvasControlOverlay interaction={interaction} surfaceRef={ref} />
      )}
    </>
  );
}
