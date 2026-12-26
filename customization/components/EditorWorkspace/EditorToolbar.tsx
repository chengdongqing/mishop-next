import { Space } from "antd";
import type { ComponentProps } from "react";
import classNames from "classnames";
import chrome from "./EditorChrome.module.css";
import { VerticalDividingLine } from "@pod/components/VerticalDividingLine/VerticalDividingLine";
/** Shared configurable toolbar; controls are supplied by each editor's capability set. */
export function EditorToolbar({ className, ...props }: ComponentProps<typeof Space>) {
  return (
    <Space
      size={0}
      split={<VerticalDividingLine />}
      className={classNames(chrome.toolbar, className)}
      {...props}
    />
  );
}
