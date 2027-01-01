"use client";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { SvgCompositePainter, type SvgCompositeLayer } from "render-lattice/svg";

/** React owns the host and live source lifecycle. RenderLattice owns every
 * generic SVG child, local fit, mask, opacity and vector placement. */
export function SvgCompositeSurface({
  width,
  height,
  layers,
  className,
  style,
}: {
  width: number;
  height: number;
  layers: readonly SvgCompositeLayer[];
  className?: string;
  style?: CSSProperties;
}) {
  "use no memo";
  const root = useRef<SVGSVGElement>(null);
  const painter = useRef<SvgCompositePainter | null>(null);
  useLayoutEffect(() => {
    if (root.current)
      (painter.current ??= new SvgCompositePainter()).drawRetained(
        root.current,
        { width, height },
        layers,
      );
  });
  return (
    <svg
      ref={root}
      aria-hidden="true"
      width="100%"
      height="100%"
      className={className}
      style={style}
    />
  );
}
