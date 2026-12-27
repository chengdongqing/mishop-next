import type { IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import { createConditionEvaluator } from "./condition-engine";

export default function filterLayers(layers: IArtworkLayer[], formGroups: IFormGroup[]) {
  const evaluator = createConditionEvaluator(layers, formGroups);
  return layers.filter(
    (layer) => !["option", "group"].includes(layer.type) && evaluator.isLayerVisible(layer),
  );
}
