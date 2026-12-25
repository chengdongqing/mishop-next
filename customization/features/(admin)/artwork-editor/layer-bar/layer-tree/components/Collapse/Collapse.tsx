import { useEditorT } from "@/i18n/admin/editor-client";
import { RightOutlined } from "@ant-design/icons";
import { Action, ActionProps } from "../Action";

export interface CollapseProps extends ActionProps {
  collapsed: boolean;
}

export const Collapse = ({ collapsed, ...props }: CollapseProps) => {
  const editorT = useEditorT();

  return (
    <Action
      {...props}
      title={collapsed ? editorT("展开") : editorT("收起")}
      aria-label={collapsed ? editorT("展开图层组") : editorT("收起图层组")}
      aria-expanded={!collapsed}
    >
      <RightOutlined
        aria-hidden="true"
        style={{
          transition: ".2s",
          transform: `rotate(${collapsed ? 0 : 90}deg)`,
        }}
      />
    </Action>
  );
};
