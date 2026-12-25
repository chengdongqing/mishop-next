import { ImageLayerOption } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";

export function filterDependentLayers(layers: IArtworkLayer[], currentLayer: IArtworkLayer) {
  return layers.filter((layer) => {
    const { property } = layer;

    return (
      layer.type === "image" &&
      property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
      property.anotherLayer?.layer === currentLayer.layer_id
    );
  });
}
