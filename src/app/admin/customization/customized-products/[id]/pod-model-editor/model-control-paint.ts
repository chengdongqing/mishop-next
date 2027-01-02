import type { BoundingRect, Position } from "@pod/types/common";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import { controlLayerFromRect } from "render-lattice/editor";

export type ProjectionControl =
  | {
      mode: "mask";
      rect: BoundingRect;
      mask: Position;
      highlight?: boolean;
      perspective?: IPerspectiveTransform;
      onStart(): void;
      onEnd(): void;
      onChange(mask: Position): void;
    }
  | {
      mode: "perspective";
      rect: BoundingRect;
      perspective: IPerspectiveTransform;
      onStart(): void;
      onEnd(): void;
      onChange(p: IPerspectiveTransform): void;
    };
/** MiShop's numeric model rect is already normalized; retain business
 * callbacks separately from RenderLattice's editable geometric layer. */
export function modelControlLayer(rect: BoundingRect, perspective?: IPerspectiveTransform) {
  return { ...controlLayerFromRect({ ...rect, scaleX: 1, scaleY: 1 }), perspective };
}
