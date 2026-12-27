import { useEditorT } from "@/i18n/admin/editor-client";
import { LockClosedIcon, LockOpenIcon } from "@heroicons/react/24/outline";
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
      <span aria-hidden="true">
        {!locked ? (
          <LockOpenIcon data-layer-line-icon aria-hidden="true" />
        ) : (
          <LockClosedIcon data-layer-line-icon aria-hidden="true" />
        )}
      </span>
    </Action>
  );
};
