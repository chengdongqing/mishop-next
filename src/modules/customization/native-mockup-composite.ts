import { nativeMockupPlacement, type NativeMockupLayer } from "./native-mockup";
import { identityMockupPerspective } from "render-lattice/core";
import { compositeSourceSize, type CompositeLayer } from "render-lattice/canvas";
import { mockupSampleCrop } from "./mockup-sample";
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
    perspective: local
      ? layer.perspective?.curvature
        ? {
            ...identityMockupPerspective(position.width, position.height),
            curvature: layer.perspective.curvature,
            bendTop: layer.perspective.bendTop,
            bendBottom: layer.perspective.bendBottom,
          }
        : undefined
      : layer.perspective,
  };
}

export function nativeMockupCompositeLayer(
  layer: NativeMockupLayer,
  source: CanvasImageSource | undefined,
  local = false,
): CompositeLayer {
  const crop =
    layer.type !== "image" && source
      ? mockupSampleCrop(layer.sampleRegion, compositeSourceSize(source))
      : undefined;
  return { ...nativeMockupGeometry(layer, local), source, crop };
}

export function nativeMockupFrameId(artworkId: number, draftArtworkId?: number) {
  return `artwork_${artworkId}${artworkId === draftArtworkId ? "_live" : ""}`;
}

export function nativeMockupSvgCompositeLayer(
  layer: NativeMockupLayer,
  local = false,
  draftArtworkId?: number,
): SvgCompositeLayer {
  const geometry = nativeMockupGeometry(layer, local);
  if (layer.type === "image")
    return { ...geometry, source: { kind: "image", href: layer.imageUrl } };
  const id = nativeMockupFrameId(layer.artworkId, draftArtworkId);
  if (!layer.sampleRegion) return { ...geometry, source: { kind: "reference", href: "#" + id } };
  // Native preview mounts references only once the actual SVG artwork is ready.
  // Read its viewBox, not the scaled visual width/height.
  const node = typeof document !== "undefined" ? document.getElementById(id) : null;
  const box =
    typeof SVGSVGElement !== "undefined" && node instanceof SVGSVGElement
      ? node.viewBox?.baseVal
      : undefined;
  if (!box || !(box.width > 0 && box.height > 0)) return geometry;
  const size = { width: box.width, height: box.height };
  return {
    ...geometry,
    source: { kind: "reference", href: "#" + id, ...size },
    crop: mockupSampleCrop(layer.sampleRegion, size),
  };
}
/** Live artwork frame; source readiness and subscriptions belong to MiShop. */
export function nativeMockupArtworkFrame(id: string): HTMLCanvasElement | undefined {
  const node = document.getElementById(id);
  return node instanceof HTMLCanvasElement && node.dataset.ready ? node : undefined;
}
