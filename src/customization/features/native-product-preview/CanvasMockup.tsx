"use client";
import { useLayoutEffect, useRef } from "react";
import type { NativeMockupLayer } from "@/modules/customization/native-mockup";
import {
  nativeMockupArtworkFrame,
  nativeMockupFrameId,
  nativeMockupCompositeLayer,
} from "@/modules/customization/native-mockup-composite";
import { watchFrames, paintCanvasFrame } from "@pod/components/ArtworkCanvas/frames";
import { CompositePainter } from "render-lattice/canvas";
import { useArtworkMaterial2D } from "@/contexts/artwork-engine";

export function CanvasMockup({
  layers,
  width,
  height,
  local = false,
  draftArtworkId,
  onPaintReady,
}: {
  layers: NativeMockupLayer[];
  width: number;
  height: number;
  local?: boolean;
  draftArtworkId?: number;
  onPaintReady?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const force2D = useArtworkMaterial2D();
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const images = new Map<string, HTMLImageElement>();
    const ids: string[] = [];
    const painter = new CompositePainter(canvas.ownerDocument, force2D);
    let notified = false;
    let alive = true;
    let gpuReady = force2D || !layers.some((layer) => layer.perspective);
    const paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!gpuReady || !(width > 0 && height > 0 && w > 0 && h > 0)) return;
      ctx.save();
      try {
        ctx.imageSmoothingQuality = "high";
        ctx.scale(w / width, h / height);
        const composite = layers.map((layer) => {
          const image =
            layer.type === "image"
              ? images.get(layer.imageUrl)
              : nativeMockupArtworkFrame(nativeMockupFrameId(layer.artworkId, draftArtworkId));
          const source =
            image instanceof HTMLImageElement && !(image.complete && image.naturalWidth)
              ? undefined
              : image;
          return nativeMockupCompositeLayer(layer, source, local);
        });
        painter.draw(ctx, composite);
        if (
          !notified &&
          composite.every((layer) => !layer.opacity || layer.visible === false || !!layer.source)
        ) {
          notified = true;
          onPaintReady?.();
        }
      } finally {
        ctx.restore();
      }
    };
    const render = () => {
      const ctx = canvas.getContext("2d");
      if (ctx) paintCanvasFrame(canvas, ctx, paint);
    };
    for (const layer of layers) {
      if (layer.type !== "image") ids.push(nativeMockupFrameId(layer.artworkId, draftArtworkId));
      else if (!images.has(layer.imageUrl)) {
        const img = new Image();
        images.set(layer.imageUrl, img);
        img.onload = render;
        img.src = layer.imageUrl;
      }
    }
    const stop = watchFrames(canvas, ids, paint);
    if (!gpuReady)
      void painter.prepareGPU().then(() => {
        if (!alive) return;
        gpuReady = true;
        render();
      });
    return () => {
      alive = false;
      stop?.();
      painter.dispose();
      images.forEach((img) => {
        img.onload = null;
      });
    };
  }, [width, height, layers, local, force2D, draftArtworkId, onPaintReady]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute! inset-0 h-full w-full"
    />
  );
}
