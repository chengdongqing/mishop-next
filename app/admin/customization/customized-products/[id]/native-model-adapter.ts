import {
  nativeMockupPlacement,
  type NativeMockupComposition,
  type NativeMockupLayer,
} from "@/modules/customization/native-mockup";
import type { PresentationArtwork } from "@/modules/customization/product-presentation-model";
import type { ICampaignLayer } from "@pod/types/campaign";
export function toPodModelLayers(
  composition: NativeMockupComposition,
  artworks: PresentationArtwork[],
): ICampaignLayer[] {
  return [...composition.layers].reverse().map((layer) => {
    const placement = nativeMockupPlacement(layer),
      art = layer.type === "image" ? undefined : artworks.find((a) => a.id === layer.artworkId);
    return {
      id: layer.id,
      title:
        layer.title ??
        (layer.type === "image" ? "图片图层" : (art?.name ?? String(layer.artworkId))),
      visible: layer.visible ?? true,
      type: layer.type === "image" ? "image" : "print",
      url: layer.type === "image" ? layer.imageUrl : (art?.previewUrl ?? ""),
      artwork_id: layer.type === "image" ? undefined : layer.artworkId,
      nativeImageWidth: layer.type === "image" ? layer.imageWidth : undefined,
      nativeImageHeight: layer.type === "image" ? layer.imageHeight : undefined,
      rect: {
        left: placement.left,
        top: placement.top,
        width: layer.width,
        height: layer.height,
        angle: layer.angle,
      },
      opacity: layer.opacity,
      mask_enabled: !!layer.mask,
      mask_position: layer.mask ? { ...layer.mask } : undefined,
      perspective_enabled: !!layer.perspective,
      perspective_transform: layer.perspective
        ? {
            tl: { ...layer.perspective.tl },
            tr: { ...layer.perspective.tr },
            bl: { ...layer.perspective.bl },
            br: { ...layer.perspective.br },
          }
        : undefined,
    };
  });
}
export function fromPodModelLayers(layers: ICampaignLayer[]): NativeMockupLayer[] {
  return [...layers].reverse().map((layer) => {
    const r = layer.rect;
    const common = {
      id: layer.id,
      title: layer.title.trim().slice(0, 120) || undefined,
      visible: layer.visible,
      opacity: layer.opacity ?? 1,
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      angle: r.angle,
      originX: "left" as const,
      originY: "top" as const,
      ...(layer.mask_enabled && layer.mask_position ? { mask: { ...layer.mask_position } } : {}),
      ...(layer.perspective_enabled && layer.perspective_transform
        ? {
            perspective: {
              tl: { ...layer.perspective_transform.tl },
              tr: { ...layer.perspective_transform.tr },
              bl: { ...layer.perspective_transform.bl },
              br: { ...layer.perspective_transform.br },
            },
          }
        : {}),
    };
    if (layer.type === "image") {
      if (!layer.nativeImageWidth || !layer.nativeImageHeight)
        throw Error("Image intrinsic dimensions unavailable");
      return {
        ...common,
        type: "image",
        imageUrl: layer.url,
        imageWidth: layer.nativeImageWidth,
        imageHeight: layer.nativeImageHeight,
      };
    }
    if (!layer.artwork_id) throw Error("Printing artwork is missing");
    return { ...common, type: "print", artworkId: layer.artwork_id };
  });
}
