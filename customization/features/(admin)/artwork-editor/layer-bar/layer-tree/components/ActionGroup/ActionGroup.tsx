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
    <div
      className={`${styles.ActionGroup} absolute! top-0 right-0 h-full flex items-center bg-inherit z-[1]`}
    >
      {type !== "group" && (
        <button
          type="button"
          title={editorT("编辑")}
          aria-label={editorT("编辑图层")}
          className="w-[20px] h-full text-[12px] flex items-center justify-center cursor-pointer opacity-60 transition-opacity duration-200 ease-[ease] hover:opacity-100"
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
          className="w-[20px] h-full text-[12px] flex items-center justify-center cursor-pointer opacity-60 transition-opacity duration-200 ease-[ease] hover:opacity-100"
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
        className="w-[20px] h-full text-[12px] flex items-center justify-center cursor-pointer opacity-60 transition-opacity duration-200 ease-[ease] hover:opacity-100"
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
        className="w-[20px] h-full text-[12px] flex items-center justify-center cursor-pointer opacity-60 transition-opacity duration-200 ease-[ease] hover:opacity-100"
        onClick={onRemove}
      >
        <span aria-hidden="true">
          <CloseOutlined />
        </span>
      </button>
    </div>
  );
});
