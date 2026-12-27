import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { TreeLayer } from "../../types";
import { Dropdown } from "antd";
import { EditorLayerTitle } from "@pod/components/EditorWorkspace/EditorLayerTitle";
import { memo, useMemo } from "react";

export const LayerTitle = memo(function LayerTitle({
  layer,
  isEditing,
  onIsEditingChange,
}: {
  layer: TreeLayer;
  isEditing: boolean;
  onIsEditingChange(value: boolean): void;
}) {
  const editorT = useEditorT();

  const { editLayer } = useEditorActions();
  const menuItems = useMemo(() => {
    if (layer.type === "image") {
      return [
        {
          key: "1",
          label: editorT("查看大图"),
          onClick() {
            window.open(layer.url);
          },
        },
      ];
    }
    return [];
  }, [layer.type, layer.url, editorT]);

  return (
    <Dropdown menu={{ items: menuItems }} trigger={["contextMenu"]}>
      <EditorLayerTitle
        title={layer.title}
        isEditing={isEditing}
        onIsEditingChange={onIsEditingChange}
        editable={layer.selectable}
        placeholder={editorT("名称")}
        className="flex-1 max-w-[20vw] ps-[10px] text-ellipsis"
        style={{ fontWeight: layer.type === "group" ? "bold" : undefined }}
        onRename={(title) =>
          editLayer(layer.id, (draft) => {
            draft.title = title;
          })
        }
      />
    </Dropdown>
  );
});
