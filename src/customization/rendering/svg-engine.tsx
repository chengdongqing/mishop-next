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
  return (
    <svg
      id={id}
      xmlns="http://www.w3.org/2000/svg"
      width={displayWidth}
      height={displayHeight}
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
