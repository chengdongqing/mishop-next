import type { IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import { PreviewSession } from "@pod/stores/preview/preview-session";
import { createConditionEvaluator } from "@pod/utils/artwork/condition-engine";
import { useEffect, useMemo, useSyncExternalStore } from "react";

export function createPreviewSession(layers: IArtworkLayer[], groups: IFormGroup[]) {
  return new PreviewSession(groups, layers, (orderedLayers, groups) => {
    const evaluator = createConditionEvaluator(orderedLayers, groups);
    return {
      visibleGroups: groups.filter((group) => evaluator.isFormVisible(group)),
      visibleLayers: orderedLayers.filter(
        (layer) => !["option", "group"].includes(layer.type) && evaluator.isLayerVisible(layer),
      ),
    };
  });
}

export function usePreviewSession(layers: IArtworkLayer[], groups: IFormGroup[]) {
  const session = useMemo(() => createPreviewSession(layers, groups), [layers, groups]);
  useEffect(() => session.observeActions(), [session]);
  return session;
}

export function usePreviewSnapshot<T>(session: PreviewSession, select: () => T): T {
  return useSyncExternalStore(session.subscribe, select, select);
}
