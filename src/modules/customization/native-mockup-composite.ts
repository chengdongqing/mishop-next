import { nativeMockupPlacement, type NativeMockupLayer } from "./native-mockup";
import type { CompositeLayer } from "render-lattice/canvas";
import type { SvgCompositeLayer } from "render-lattice/svg";

/** Native mockup contract → renderer-neutral frame. Business ownership,
 * approvals and frame loading remain here; placement/clip/warp/opacity are
 * rendered once by RenderLattice. Layers already arrive bottom first. */
function nativeMockupGeometry(layer: NativeMockupLayer, local: boolean) {
  const position = nativeMockupPlacement(layer);
  return {
    x: local ? 0 : position.left,
    y: local ? 0 : position.top,
    width: position.width,
    height: position.height,
    rotation: local ? 0 : layer.angle,
    opacity: local ? 1 : layer.opacity,
    visible: layer.visible,
    fit: layer.type === "image" ? ("stretch" as const) : ("contain" as const),
    mask: layer.mask,
    perspective: local ? undefined : layer.perspective,
  };
}

export function nativeMockupCompositeLayer(
  layer: NativeMockupLayer,
  source: CanvasImageSource | undefined,
  local = false,
): CompositeLayer {
  return { ...nativeMockupGeometry(layer, local), source };
}

export function nativeMockupFrameId(artworkId: number, draftArtworkId?: number) {
  return `artwork_${artworkId}${artworkId === draftArtworkId ? "_live" : ""}`;
}

export function nativeMockupSvgCompositeLayer(
  layer: NativeMockupLayer,
  local = false,
  draftArtworkId?: number,
): SvgCompositeLayer {
  return {
    ...nativeMockupGeometry(layer, local),
    source:
      layer.type === "image"
        ? { kind: "image", href: layer.imageUrl }
        : { kind: "reference", href: `#${nativeMockupFrameId(layer.artworkId, draftArtworkId)}` },
  };
}
/** Live artwork frame; source readiness and subscriptions belong to MiShop. */
export function nativeMockupArtworkFrame(id: string): HTMLCanvasElement | undefined {
  const node = document.getElementById(id);
  return node instanceof HTMLCanvasElement && node.dataset.ready ? node : undefined;
}
