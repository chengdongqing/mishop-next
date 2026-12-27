import { DragHandleIcon } from "@/components/icons/customization/drag-handle";
import { useEditorT } from "@/i18n/admin/editor-client";
import { Action, ActionProps } from "../Action";

export const Handle = (props: ActionProps) => {
  const editorT = useEditorT();

  return (
    <Action
      cursor="grab"
      aria-label={editorT("调整图层顺序")}
      data-cypress="draggable-handle"
      {...props}
    >
      <DragHandleIcon />
    </Action>
  );
};
