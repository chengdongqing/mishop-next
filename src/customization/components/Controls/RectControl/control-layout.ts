import type { CSSProperties } from "react";
import type { BoundingRect, OriginX } from "@pod/types/common";
import {
  controlLayerFromRect,
  rectControlGeometry,
  controlVisual,
  controlTokens,
} from "render-lattice/editor";

/** Bridge RenderLattice's CSS-pixel control geometry to the existing themed
 * React elements. Layout is shared with native Canvas; event lifecycle and
 * LiquidGlass/Ant Design semantics remain owned by MiShop. */
export function controlDomLayout(rect: BoundingRect, zoom: number, textAlign?: OriginX) {
  const layer = controlLayerFromRect({ ...rect, scaleX: 1, scaleY: 1 }, textAlign);
  const visual = controlVisual(rectControlGeometry(layer, zoom), zoom);
  const { border } = controlTokens;
  const style = {
    width: rect.width * zoom,
    height: rect.height * zoom,
    transformOrigin: `${(layer.pivot?.x ?? rect.width / 2) * zoom}px ${(layer.pivot?.y ?? rect.height / 2) * zoom}px`,
    transform: `translate(${layer.x * zoom}px, ${layer.y * zoom}px) rotate(${rect.angle}deg)`,
    "--selection-border": `${border}px`,
  } as CSSProperties;
  const badge = (kind: "angle" | "size") => {
    const label = visual.labels.find((l) => l.kind === kind)!;
    return {
      text: label.text,
      style: {
        left: visual.w + label.x - label.width / 2 - border,
        top: visual.h + label.y - label.height / 2 - border,
        width: label.width,
        height: label.height,
        transform: "none",
      } satisfies CSSProperties,
    };
  };
  const knob = (name: string): CSSProperties => {
    const p = visual.knobs.find((k) => k.name === name)!;
    return {
      left: visual.w + p.x - border,
      top: visual.h + p.y - border,
      right: "auto",
      bottom: "auto",
      width: p.r * 2,
      height: p.r * 2,
      transform: "translate(-50%, -50%)",
    };
  };
  const stem = {
    left: visual.w + visual.stem.x - border,
    top: visual.h + visual.stem.y - border,
    width: visual.stem.width,
    height: visual.stem.height,
    transform: "none",
  } satisfies CSSProperties;
  return { style, badge, knob, stem };
}
