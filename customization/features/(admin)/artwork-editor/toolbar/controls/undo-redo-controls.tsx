import { EditorUndoRedoControls } from "@pod/components/EditorWorkspace/EditorUndoRedoControls";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { memo } from "react";

export default memo(function UndoRedoControls() {
  const canUndo = useEditor((state) => state.canUndo);
  const canRedo = useEditor((state) => state.canRedo);
  const { undo, redo } = useEditorActions();
  return <EditorUndoRedoControls canUndo={canUndo} canRedo={canRedo} undo={undo} redo={redo} />;
});
