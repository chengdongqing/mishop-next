import { EditorButton } from "@pod/components";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ACTION_KEY } from "@pod/utils/common";
import { hasInputFocused } from "@pod/utils/document";
import { RedoOutlined, UndoOutlined } from "@ant-design/icons";
import { Space } from "antd";
import { memo, useEffect } from "react";

const UndoRedoControls = memo(function UndoRedoControls() {
  const canUndo = useEditor((state) => state.canUndo);
  const canRedo = useEditor((state) => state.canRedo);
  const { undo, redo } = useEditorActions();

  /**
   * 支持键盘控制
   */
  useKeyboardControl(undo, redo);

  return (
    <Space>
      <EditorButton
        small
        title={`撤销(${ACTION_KEY}+Z)`}
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={!canUndo}
        onClick={undo}
      >
        <UndoOutlined />
      </EditorButton>
      <EditorButton
        small
        title={`重做(${ACTION_KEY}+Shift+Z)`}
        aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
        disabled={!canRedo}
        onClick={redo}
      >
        <RedoOutlined />
      </EditorButton>
    </Space>
  );
});

function useKeyboardControl(undo: () => void, redo: () => void) {
  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey || hasInputFocused()) return;
      if (e.metaKey || e.ctrlKey) {
        const key = e.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        e.preventDefault();
        if (key === "y" || e.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    }
    document.addEventListener("keydown", handleKeydown);

    return () => {
      document.removeEventListener("keydown", handleKeydown);
    };
  }, [undo, redo]);
}

export default UndoRedoControls;
