import type { ICampaignLayer, IPerspectiveTransform } from "@pod/types/campaign";
import type { BoundingRect, Position } from "@pod/types/common";
import type { CompositeOverlay } from "render-lattice/canvas";

/** Business-only model editing state. Both native SVG and native Canvas see
 * exactly the same current rect, mask, perspective, frame source and label. */
export function modelLayerPresentation(
  layer: ICampaignLayer,
  overrides: {
    rect?: BoundingRect | null;
    mask?: Position | null;
    perspective?: IPerspectiveTransform | null;
  },
  previewArtwork: boolean,
  zoom: number,
  unavailableArtworkIds: readonly number[] = [],
) {
  const rect = overrides.rect ?? layer.rect;
  const mask = layer.mask_enabled
    ? (overrides.mask ??
      layer.mask_position ?? { left: 0, top: 0, width: rect.width, height: rect.height })
    : undefined;
  const perspective = layer.perspective_enabled
    ? (overrides.perspective ?? layer.perspective_transform)
    : undefined;
  const label = layer.type === "print" && !previewArtwork;
  const overlay: CompositeOverlay | undefined =
    layer.mask_enabled || label
      ? {
          fill: layer.mask_enabled ? "rgba(76,194,73,.5)" : "rgba(13,38,143,.5)",
          label: label
            ? { text: layer.title, fontSize: Math.max(rect.width * 0.08, 12 / zoom), color: "#fff" }
            : undefined,
        }
      : undefined;
  const source = label
    ? undefined
    : layer.type === "print" &&
        layer.artwork_id &&
        !unavailableArtworkIds.includes(layer.artwork_id)
      ? { kind: "artwork" as const, id: layer.artwork_id }
      : layer.url
        ? { kind: "image" as const, url: layer.url }
        : undefined;
  return { rect, mask, perspective, overlay, source };
}
