import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { ACTION_KEY } from "@pod/utils/common";
import { hasInputFocused } from "@pod/utils/document";
import { useEditorT } from "@/i18n/admin/editor-client";
import { RedoOutlined, UndoOutlined } from "@ant-design/icons";
import { Space } from "antd";
import { memo, useEffect } from "react";

type Props = { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };

/** The same toolbar and keyboard interaction for all editors. */
export const EditorUndoRedoControls = memo(function EditorUndoRedoControls({
  canUndo,
  canRedo,
  undo,
  redo,
}: Props) {
  const t = useEditorT();
  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey || hasInputFocused()) return;
      if (!e.metaKey && !e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    }
    document.addEventListener("keydown", handleKeydown);
    return () => document.removeEventListener("keydown", handleKeydown);
  }, [undo, redo]);

  return (
    <Space>
      <EditorButton
        small
        title={`${t("撤销")}(${ACTION_KEY}+Z)`}
        aria-label={t("撤销")}
        aria-keyshortcuts="Control+Z Meta+Z"
        disabled={!canUndo}
        onClick={undo}
      >
        <UndoOutlined />
      </EditorButton>
      <EditorButton
        small
        title={`${t("重做")}(${ACTION_KEY}+Shift+Z)`}
        aria-label={t("重做")}
        aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
        disabled={!canRedo}
        onClick={redo}
      >
        <RedoOutlined />
      </EditorButton>
    </Space>
  );
});
