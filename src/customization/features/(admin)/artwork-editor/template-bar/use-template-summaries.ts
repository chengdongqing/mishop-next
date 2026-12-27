import {
  selectTemplates,
  useEditor,
  type EditorState,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkTemplate } from "@pod/types/artwork";
import { useMemo } from "react";

export type TemplateSummary = Pick<IArtworkTemplate, "id" | "name">;

function createSelector() {
  let previous: TemplateSummary[] = [];
  return (state: EditorState) => {
    const templates = selectTemplates(state);
    if (
      templates.length === previous.length &&
      templates.every(
        (item, index) => item.id === previous[index].id && item.name === previous[index].name,
      )
    )
      return previous;
    previous = templates.map(({ id, name }) => ({ id, name }));
    return previous;
  };
}

export function useTemplateSummaries() {
  return useEditor(useMemo(createSelector, []));
}
