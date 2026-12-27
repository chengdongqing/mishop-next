import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";

export function usePersonalizeStatusChange() {
  const layerEvent$ = useEditor((state) => state.layerEvent$);
  const { editLayers } = useEditorActions();

  layerEvent$.useSubscription(({ layerId, data }) => {
    if (!data.personalizeEnabled) return;
    editLayers((layers) => {
      for (const layer of layers) {
        if (layer.type !== "music" || !layer.property.individuation_music) continue;
        const im = layer.property.individuation_music;
        for (const field of [
          "coverLayerId",
          "titleLayerId",
          "artistLayerId",
          "durationLayerId",
        ] as const) {
          if (im[field] === layerId) im[field] = undefined;
        }
      }
    });
  });
}
