import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayerKeyboardShortcuts } from "@pod/hooks/artwork/useLayerManager";
import ActionGroup from "./action-group";
import LayerTree from "./layer-tree";

export default function LayerBar() {
  const currentTemplateId = useEditor((state) => state.currentTemplateId);
  const { setSelection } = useEditorActions();
  useLayerKeyboardShortcuts();

  return (
    <div
      style={{
        flex: 1,
        overflowY: "auto",
      }}
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.click();
        }
      }}
      onClick={() => {
        setSelection({ currentLayerId: null, temporaryLayerGroup: [] });
      }}
    >
      <LayerTree key={currentTemplateId} />
      <ActionGroup />
    </div>
  );
}
