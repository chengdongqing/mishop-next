import { Button, ButtonProps, Tooltip } from "antd";
import { TooltipPlacement, TooltipRef } from "antd/lib/tooltip";
import clsx from "clsx";
import { Ref } from "react";
import { editorButtonClasses } from "../EditorWorkspace/editor-chrome-classes";

interface EditorButtonProps extends ButtonProps {
  ref?: Ref<TooltipRef>;
  title?: string;
  small?: boolean;
  placement?: TooltipPlacement;
}

export function EditorButton(props: EditorButtonProps) {
  const { ref, title, small, placement = "top", children, icon, ...rest } = props;

  return (
    <Tooltip title={title} placement={placement} ref={ref}>
      <Button
        {...rest}
        aria-label={rest["aria-label"] || title}
        icon={icon ? <span aria-hidden="true">{icon}</span> : undefined}
        type={"text"}
        size={"small"}
        className={clsx(editorButtonClasses.base, small && editorButtonClasses.small)}
      >
        {title && typeof children !== "string" ? (
          <span aria-hidden="true">{children}</span>
        ) : (
          children
        )}
      </Button>
    </Tooltip>
  );
}
