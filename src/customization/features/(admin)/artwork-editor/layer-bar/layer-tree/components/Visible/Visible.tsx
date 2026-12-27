import { useEditorT } from "@/i18n/admin/editor-client";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import { Action, ActionProps } from "../Action";

export interface VisibleProps extends ActionProps {
  visible?: boolean;
}

export const Visible = ({ visible, ...props }: VisibleProps) => {
  const editorT = useEditorT();

  return (
    <Action
      {...props}
      title={visible ? editorT("隐藏") : editorT("显示")}
      aria-label={visible ? editorT("隐藏图层") : editorT("显示图层")}
      highlight={!visible}
    >
      <span aria-hidden="true">
        {visible ? (
          <EyeIcon data-layer-line-icon aria-hidden="true" />
        ) : (
          <EyeSlashIcon data-layer-line-icon aria-hidden="true" />
        )}
      </span>
    </Action>
  );
};
