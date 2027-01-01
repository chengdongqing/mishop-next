"use client";
import { useLayoutEffect, useRef } from "react";
import { NativeCanvasSurface } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { drawArtwork, watchFrames } from "@pod/components/ArtworkCanvas/frames";
import type { ArtworkReferenceProps, ArtworkSurfaceProps, RendererPlugin } from "./engine-contract";
function CanvasSurface({
  width,
  height,
  sourceId,
  controls,
  interactive,
  children,
}: ArtworkSurfaceProps) {
  return (
    <NativeCanvasSurface
      width={width}
      height={height}
      sourceId={sourceId}
      controls={controls}
      interactive={interactive}
    >
      {children}
    </NativeCanvasSurface>
  );
}
function CanvasReference({ id, style, label }: ArtworkReferenceProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ref.current)
      return watchFrames(ref.current, [id], (ctx, w, h) => drawArtwork(ctx, id, w, h));
  }, [id]);
  return (
    <canvas
      ref={ref}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label || undefined}
      style={{ display: "block", width: "100%", height: "100%", ...style }}
    />
  );
}
export const canvasEngine: RendererPlugin = {
  id: "canvas",
  label: "Canvas",
  Surface: CanvasSurface,
  Reference: CanvasReference,
  controls: "surface",
  sharedFrame: "raster",
};
