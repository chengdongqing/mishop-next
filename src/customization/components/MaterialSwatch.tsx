"use client";
import { useEffect, useRef } from "react";
import { createCanvasRenderer } from "render-lattice/canvas";
import type { ShapeLayer } from "render-lattice/core";
import {
  MishopAssetProvider,
  toMaterial,
  toSceneLighting,
} from "@pod/rendering/mishop-adapter/scene";
import type { Material, Lighting } from "@pod/utils/artwork/material";
let shared: ReturnType<typeof createCanvasRenderer> | undefined;
export function Swatch({
  effect,
  light,
  height = 54,
}: {
  effect?: Material;
  light: Lighting;
  height?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const current = canvas,
      abort = new AbortController(),
      assets = new MishopAssetProvider();
    shared ??= createCanvasRenderer({ rasterCachePixels: 500_000, imageCachePixels: 8_000_000 });
    const renderer = shared;
    const layer: ShapeLayer = {
      id: "surface",
      type: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      width: 80,
      height: 80,
      fill: effect?.color ?? "#808080",
      material: toMaterial(effect, (url) => assets.register(url)),
    };
    void renderer
      .prepareLayer(layer, {
        scene: { width: 80, height: 80, lighting: toSceneLighting(light), layers: [layer] },
        assets,
        signal: abort.signal,
      })
      .then((paint) => {
        try {
          if (abort.signal.aborted) return;
          const ctx = current.getContext("2d");
          if (!ctx) return;
          const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
          current.width = current.height = Math.round(Math.max(80, height) * ratio);
          ctx.setTransform(current.width / 80, 0, 0, current.height / 80, 0, 0);
          paint.draw(ctx);
        } finally {
          paint.dispose();
        }
      })
      .catch(() => {});
    return () => abort.abort();
  }, [effect, light, height]);
  return (
    <div
      className="relative overflow-hidden bg-[conic-gradient(#d7d7d7_25%,#fff_0_50%,#d7d7d7_0_75%,#fff_0)] bg-[length:12px_12px]"
      style={{ width: "100%", maxWidth: height, aspectRatio: "1 / 1" }}
    >
      <canvas
        aria-hidden="true"
        data-material-swatch=""
        className="block w-full h-full"
        ref={ref}
      />
    </div>
  );
}
