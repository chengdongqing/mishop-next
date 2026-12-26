import type { ComponentProps } from "react";
import { Row } from "antd";
import classNames from "classnames";
import { editorChromeClasses as chrome } from "./editor-chrome-classes";
/** Shared adaptive layer-row layout. Its children are capability-specific slots. */
export function EditorLayerRow({ className, ...props }: ComponentProps<typeof Row>) {
  return <Row className={classNames(chrome.layerRow, className)} {...props} />;
}
