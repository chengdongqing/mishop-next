"use client";
import { useLayoutEffect, useRef } from "react";
import {
  nativeMockupPlacement,
  type NativeMockupLayer,
} from "@/modules/customization/native-mockup";
import { drawArtwork, watchFrames } from "@pod/components/ArtworkCanvas/frames";

export function CanvasMockup({
  layers,
  width,
  height,
  local = false,
}: {
  layers: NativeMockupLayer[];
  width: number;
  height: number;
  local?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const images = new Map<string, HTMLImageElement>();
    const ids: string[] = [];
    const render = () => {
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const layer of layers) {
        if (layer.visible === false) continue;
        ctx.save();
        if (!local) {
          const p = nativeMockupPlacement(layer);
          ctx.globalAlpha = layer.opacity;
          ctx.translate(p.left + layer.width / 2, p.top + layer.height / 2);
          ctx.rotate((layer.angle * Math.PI) / 180);
          ctx.translate(-layer.width / 2, -layer.height / 2);
        }
        if (layer.mask) {
          const m = layer.mask;
          ctx.beginPath();
          ctx.rect(m.left, m.top, m.width, m.height);
          ctx.clip();
        }
        if (layer.type === "image") {
          const img = images.get(layer.imageUrl);
          if (img?.complete && img.naturalWidth)
            ctx.drawImage(img, 0, 0, layer.width, layer.height);
        } else drawArtwork(ctx, "artwork_" + layer.artworkId, layer.width, layer.height);
        ctx.restore();
      }
    };
    for (const layer of layers) {
      if (layer.type !== "image") ids.push("artwork_" + layer.artworkId);
      else if (!images.has(layer.imageUrl)) {
        const img = new Image();
        images.set(layer.imageUrl, img);
        img.onload = render;
        img.src = layer.imageUrl;
      }
    }
    const stop = watchFrames(canvas, ids, render);
    return () => {
      stop?.();
      images.forEach((img) => {
        img.onload = null;
      });
    };
  }, [width, height, layers, local]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute! inset-0 h-full w-full"
    />
  );
}
