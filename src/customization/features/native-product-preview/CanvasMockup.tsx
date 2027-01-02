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
}: {
  layers: NativeMockupLayer[];
  width: number;
  height: number;
  local?: boolean;
  draftArtworkId?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const force2D = useArtworkMaterial2D();
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const images = new Map<string, HTMLImageElement>();
    const ids: string[] = [];
    const painter = new CompositePainter(canvas.ownerDocument, force2D);
    const paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!(width > 0 && height > 0 && w > 0 && h > 0)) return;
      ctx.save();
      try {
        ctx.scale(w / width, h / height);
        painter.draw(
          ctx,
          layers.map((layer) => {
            const image =
              layer.type === "image"
                ? images.get(layer.imageUrl)
                : nativeMockupArtworkFrame(nativeMockupFrameId(layer.artworkId, draftArtworkId));
            const source =
              image instanceof HTMLImageElement && !(image.complete && image.naturalWidth)
                ? undefined
                : image;
            return nativeMockupCompositeLayer(layer, source, local);
          }),
        );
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
    return () => {
      stop?.();
      painter.dispose();
      images.forEach((img) => {
        img.onload = null;
      });
    };
  }, [width, height, layers, local, force2D, draftArtworkId]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute! inset-0 h-full w-full"
    />
  );
}
