import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { TreeLayer } from "../../types";
import { Dropdown, Input, InputRef } from "antd";
import classNames from "classnames";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import styles from "../../styles.module.css";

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
  const [title, setTitle] = useState(layer.title);

  function handleRename() {
    onIsEditingChange(false);
    if (title.trim()) {
      // 更新图层标题
      editLayer(layer.id, (draft) => {
        draft.title = title;
      });
    } else {
      setTitle(layer.title);
    }
  }

  // 自动选中文本
  const inputRef = useRef<InputRef | null>(null);
  useEffect(() => {
    if (isEditing) {
      inputRef.current?.select();
    } else {
      setTitle(layer.title);
    }
  }, [isEditing, layer.title]);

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
      <div
        className={classNames(styles.title, "text-ellipsis")}
        style={{
          fontWeight: layer.type === "group" ? "bold" : undefined,
        }}
        onDoubleClick={() => {
          if (layer.selectable) {
            setTitle(layer.title);
            onIsEditingChange(true);
          }
        }}
      >
        {!isEditing ? (
          layer.title || "--"
        ) : (
          <Input
            ref={inputRef}
            autoFocus
            placeholder={editorT("名称")}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
            onBlur={handleRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.stopPropagation();
                handleRename();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                onIsEditingChange(false);
              }
            }}
          />
        )}
      </div>
    </Dropdown>
  );
});
