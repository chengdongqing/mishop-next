import { useEditorT } from "@/i18n/admin/editor-client";
import { LayerType } from "@pod/enums/layer";
import { CloseOutlined, CopyOutlined, EditOutlined } from "@ant-design/icons";
import { memo } from "react";
import { ReplaceIcon } from "@/components/icons/customization/layers";
import styles from "../../styles.module.css";

export const ActionGroup = memo(function ActionGroup({
  type,
  onEdit,
  onReplace,
  onClone,
  onRemove,
}: {
  type: LayerType;
  onEdit?(): void;
  onReplace?(): void;
  onClone?(): void;
  onRemove?(): void;
}) {
  const editorT = useEditorT();

  return (
    <div className={styles.ActionGroup}>
      {type !== "group" && (
        <button
          type="button"
          title={editorT("编辑")}
          aria-label={editorT("编辑图层")}
          className={styles.actionItem}
          onClick={onEdit}
        >
          <span aria-hidden="true">
            <EditOutlined />
          </span>
        </button>
      )}
      {type === "image" && (
        <button
          type="button"
          title={editorT("替换")}
          aria-label={editorT("替换图层")}
          className={styles.actionItem}
          onClick={onReplace}
        >
          <span aria-hidden="true">
            <ReplaceIcon />
          </span>
        </button>
      )}
      <button
        type="button"
        title={editorT("复制")}
        aria-label={editorT("复制图层")}
        className={styles.actionItem}
        onClick={onClone}
      >
        <span aria-hidden="true">
          <CopyOutlined />
        </span>
      </button>
      <button
        type="button"
        title={editorT("删除")}
        aria-label={editorT("删除图层")}
        className={styles.actionItem}
        onClick={onRemove}
      >
        <span aria-hidden="true">
          <CloseOutlined />
        </span>
      </button>
    </div>
  );
});
