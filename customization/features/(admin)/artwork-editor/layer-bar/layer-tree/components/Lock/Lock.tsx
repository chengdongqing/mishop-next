import { useEditorT } from "@/i18n/admin/editor-client";
import { LockOutlined, UnlockOutlined } from "@ant-design/icons";
import { Action, ActionProps } from "../Action";

export interface LockProps extends ActionProps {
  locked?: boolean;
}

export const Lock = ({ locked, ...props }: LockProps) => {
  const editorT = useEditorT();

  return (
    <Action
      {...props}
      title={locked ? editorT("解锁") : editorT("锁定")}
      aria-label={locked ? editorT("解锁图层") : editorT("锁定图层")}
      highlight={locked === true}
    >
      <span aria-hidden="true">{!locked ? <UnlockOutlined /> : <LockOutlined />}</span>
    </Action>
  );
};
