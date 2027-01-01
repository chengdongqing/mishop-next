import { useLayoutEffect, useRef } from "react";
import { fitSvgViewport } from "render-lattice/svg";
import type { ArtworkReferenceProps, ArtworkSurfaceProps, RendererPlugin } from "./engine-contract";
export function SvgSurface({
  width,
  height,
  id,
  displayWidth,
  displayHeight,
  className,
  interactive,
  children,
}: ArtworkSurfaceProps) {
  const root = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = root.current;
    if (!svg || !interactive) return;
    const board = svg.closest<HTMLElement>("[data-editor-canvas-surface]"),
      viewport = svg.closest<HTMLElement>("[data-editor-viewport]");
    if (!board || !viewport) {
      if (displayWidth) svg.setAttribute("width", String(displayWidth));
      if (displayHeight) svg.setAttribute("height", String(displayHeight));
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      fitSvgViewport(svg, board, viewport, width, height);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(board);
    observer.observe(viewport);
    viewport.addEventListener("scroll", schedule, { passive: true });
    update();
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [interactive, width, height, displayWidth, displayHeight]);
  return (
    <svg
      ref={root}
      id={id}
      xmlns="http://www.w3.org/2000/svg"
      width={interactive ? undefined : displayWidth}
      height={interactive ? undefined : displayHeight}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      data-artwork-canvas={interactive ? "" : undefined}
    >
      {children}
    </svg>
  );
}
function SvgReference({ children }: ArtworkReferenceProps) {
  return children;
}
export const svgEngine: RendererPlugin = {
  id: "svg",
  label: "SVG",
  Surface: SvgSurface,
  Reference: SvgReference,
  controls: "overlay",
  sharedFrame: "vector",
};
