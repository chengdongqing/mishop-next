import { Space } from "antd";
import type { ComponentProps } from "react";
import clsx from "clsx";
import { editorChromeClasses as chrome } from "./editor-chrome-classes";
import { VerticalDividingLine } from "@pod/components/VerticalDividingLine/VerticalDividingLine";
/** Shared configurable toolbar; controls are supplied by each editor's capability set. */
export function EditorToolbar({
  className,
  ...props
}: Omit<ComponentProps<typeof Space>, "direction" | "split">) {
  return (
    <Space
      data-editor-toolbar
      size={0}
      separator={<VerticalDividingLine />}
      className={clsx(chrome.toolbar, className)}
      {...props}
    />
  );
}
