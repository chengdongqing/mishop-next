import { useEditorT } from "@/i18n/admin/editor-client";
import { EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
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
      <span aria-hidden="true">{visible ? <EyeOutlined /> : <EyeInvisibleOutlined />}</span>
    </Action>
  );
};
