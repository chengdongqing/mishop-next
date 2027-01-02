"use client";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CanvasInteraction } from "./interaction";
import { canvasBackingRatio, editorViewport } from "render-lattice/canvas";

/** A separate, viewport-sized native Canvas. It does not serialize artwork or
 * expand the main artboard raster. The same interaction controller drives
 * selection/hit testing and content/gesture callbacks in both Canvas modes. */
export function CanvasControlOverlay({
  interaction,
  surfaceRef,
}: {
  interaction: CanvasInteraction;
  surfaceRef: RefObject<HTMLCanvasElement | null>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const surface = surfaceRef.current;
    const host = surface?.parentElement;
    const viewport = surface && editorViewport(surface);
    if (!canvas || !surface || !host || !viewport) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    const model = surface.hasAttribute("data-model-composition-canvas");
    const onScroll = () => {
      if (model) {
        const view = viewport.getBoundingClientRect();
        const tile = canvas.getBoundingClientRect();
        const x = view.left + viewport.clientLeft,
          y = view.top + viewport.clientTop;
        if (
          tile.left <= x &&
          tile.top <= y &&
          tile.right >= x + viewport.clientWidth &&
          tile.bottom >= y + viewport.clientHeight
        )
          return;
      }
      invalidate();
    };
    const paint = () => {
      frame = 0;
      const bounds = viewport.getBoundingClientRect();
      const parent = host.getBoundingClientRect();
      let left = bounds.left + viewport.clientLeft,
        top = bounds.top + viewport.clientTop;
      let w = viewport.clientWidth,
        h = viewport.clientHeight;
      if (!(w > 0 && h > 0)) return;
      // Let native scrolling carry controls with the model. Keep the tile
      // inside the host so it cannot enlarge the scroll range or reduce DPR.
      if (model) {
        const dx = Math.min(96, Math.floor((parent.width - w) / 2));
        const dy = Math.min(96, Math.floor((parent.height - h) / 2));
        if (
          dx > 0 &&
          dy > 0 &&
          left >= parent.left &&
          top >= parent.top &&
          left + w <= parent.right &&
          top + h <= parent.bottom &&
          canvasBackingRatio(w + dx * 2, h + dy * 2) >= canvasBackingRatio(w, h)
        ) {
          w += dx * 2;
          h += dy * 2;
          left = Math.max(parent.left, Math.min(left - dx, parent.right - w));
          top = Math.max(parent.top, Math.min(top - dy, parent.bottom - h));
        }
      }
      // Track the visible workspace inside its scrollable stage. This paint
      // surface is never clipped to the main Canvas's 48px artboard gutters.
      canvas.style.left = `${left - parent.left}px`;
      canvas.style.top = `${top - parent.top}px`;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ratio = canvasBackingRatio(w, h);
      const width = Math.max(1, Math.round(w * ratio));
      const height = Math.max(1, Math.round(h * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.resetTransform();
      ctx.clearRect(0, 0, width, height);
      const origin = interaction.canvasOrigin(surface);
      ctx.scale(width / w, height / h);
      ctx.translate(origin.x - left, origin.y - top);
      ctx.scale(interaction.scale, interaction.scale);
      interaction.draw(ctx);
      canvas.dataset.ready = "true";
    };
    const invalidate = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const paintNow = () => {
      if (frame) cancelAnimationFrame(frame);
      paint();
    };
    const detach = interaction.attachOverlay(invalidate, paintNow);
    const unbind = interaction.bindOverlay(canvas, surface);
    const resize = new ResizeObserver(invalidate);
    resize.observe(viewport);
    resize.observe(host);
    viewport.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", invalidate);
    invalidate();
    return () => {
      unbind();
      detach();
      cancelAnimationFrame(frame);
      resize.disconnect();
      viewport.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", invalidate);
      delete canvas.dataset.ready;
    };
  }, [interaction, surfaceRef]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-editor-controls-canvas=""
      style={{
        position: "absolute",
        display: "block",
        width: 0,
        height: 0,
        zIndex: 3,
        touchAction: "auto",
        pointerEvents: "auto",
      }}
    />
  );
}
