import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkLayerTools } from "@pod/types/artwork";
import { useShallow } from "zustand/react/shallow";

/** Subscribe only to fields actually displayed by this control. */
export function useToolbarFields<K extends keyof IArtworkLayerTools>(
  ...keys: K[]
): Pick<IArtworkLayerTools, K> {
  return useEditor(
    useShallow((state) => {
      const layer = selectCurrentLayer(state);
      const tools = layer?.tools;
      const patch = state.textResize?.layerId === layer?.id ? state.textResize : null;
      return Object.fromEntries(
        keys.map((key) => [key, key === "fontSize" && patch ? patch.fontSize : tools?.[key]]),
      ) as Pick<IArtworkLayerTools, K>;
    }),
  );
}
