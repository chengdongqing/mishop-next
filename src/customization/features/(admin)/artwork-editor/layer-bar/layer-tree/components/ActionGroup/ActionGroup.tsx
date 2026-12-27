import { useEditorT } from "@/i18n/admin/editor-client";
import { LayerType } from "@pod/enums/layer";
import {
  TrashIcon,
  DocumentDuplicateIcon,
  PencilSquareIcon,
  ArrowsRightLeftIcon,
} from "@heroicons/react/24/outline";
import { memo } from "react";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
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
      className={`${styles.ActionGroup} absolute! top-0 end-0 h-full flex items-center gap-0.5 pe-1 bg-inherit z-[1]`}
    >
      {type !== "group" && (
        <button
          type="button"
          title={editorT("编辑")}
          aria-label={editorT("编辑图层")}
          className={chrome.iconAction}
          onClick={onEdit}
        >
          <span aria-hidden="true">
            <PencilSquareIcon className="size-4 shrink-0" aria-hidden="true" />
          </span>
        </button>
      )}
      {type === "image" && (
        <button
          type="button"
          title={editorT("替换")}
          aria-label={editorT("替换图层")}
          className={chrome.iconAction}
          onClick={onReplace}
        >
          <span aria-hidden="true">
            <ArrowsRightLeftIcon className="size-4 shrink-0" aria-hidden="true" />
          </span>
        </button>
      )}
      <button
        type="button"
        title={editorT("复制")}
        aria-label={editorT("复制图层")}
        className={chrome.iconAction}
        onClick={onClone}
      >
        <span aria-hidden="true">
          <DocumentDuplicateIcon className="size-4 shrink-0" aria-hidden="true" />
        </span>
      </button>
      <button
        type="button"
        title={editorT("删除")}
        aria-label={editorT("删除图层")}
        className={chrome.iconAction}
        onClick={onRemove}
      >
        <span aria-hidden="true">
          <TrashIcon className="size-4 shrink-0" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
});
