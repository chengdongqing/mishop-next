import {
  selectCurrentLayer,
  useEditor,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import type { IResourceCategory } from "@pod/types/resource";
import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";

/** Bind a form command to the displayed layer and template (including async callbacks). */
export function useLayerEdit(layerId?: number) {
  const api = useEditorApi();
  const artworkId = useEditor((state) => state.artwork?.id);
  const id = useEditor((state) => layerId ?? state.currentLayerId);
  const templateId = useEditor((state) => state.currentTemplateId);
  const { editLayer } = useEditorActions();
  return useCallback(
    (recipe: (draft: IArtworkLayer) => void) => {
      if (id != null && templateId != null && api.getState().artwork?.id === artworkId)
        editLayer(id, recipe, templateId);
    },
    [id, templateId, artworkId, api, editLayer],
  );
}

const EMPTY_RESOURCES: IResourceCategory[] = [];
export function useEditorResources() {
  return useEditor((state) => state.artwork?.clipart_categories ?? EMPTY_RESOURCES);
}

/** Resource cache changes are document commands but not design-layer history. */
export function useResourceEdit() {
  const artworkId = useEditor((state) => state.artwork?.id);
  const { editDocument } = useEditorActions();
  return useCallback(
    (recipe: (resources: IResourceCategory[]) => void) => {
      editDocument((draft) => {
        if (draft.id === artworkId) recipe((draft.clipart_categories ??= []));
      });
    },
    [artworkId, editDocument],
  );
}

/** Subscribe only to the requested field or stable nested property reference. */
export function useLayerValue<T>(select: (layer: IArtworkLayer | null) => T): T {
  return useEditor((state) => select(selectCurrentLayer(state)));
}
/** Shallow field groups ensure changing unrelated properties or geometry does
 * not rerender this form. Nested values retain their shared store references. */
export function useLayerPropertyFields<
  K extends keyof IArtworkLayerProperty,
  F extends keyof NonNullable<IArtworkLayerProperty[K]>,
>(key: K, fields: readonly F[]): Pick<NonNullable<IArtworkLayerProperty[K]>, F> | undefined {
  return useEditor(
    useShallow((state) => {
      const layer = selectCurrentLayer(state);
      const group = layer?.property[key] as NonNullable<IArtworkLayerProperty[K]> | undefined;
      if (!group) return undefined;
      const patch = state.textResize?.layerId === layer?.id ? state.textResize : null;
      return Object.fromEntries(
        fields.map((field) => [
          field,
          key === "base_text" && field === "fixedWidth" && patch?.fixedWidth !== undefined
            ? patch.fixedWidth
            : (group as Record<PropertyKey, unknown>)[field],
        ]),
      ) as Pick<NonNullable<IArtworkLayerProperty[K]>, F>;
    }),
  );
}
