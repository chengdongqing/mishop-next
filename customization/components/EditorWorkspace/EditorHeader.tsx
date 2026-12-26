import { Row } from "antd";
import type { ComponentProps } from "react";
import classNames from "classnames";
import chrome from "./EditorChrome.module.css";

/** Header layout shared by both editor types; business actions remain slots. */
export function EditorHeader({ className, ...props }: ComponentProps<typeof Row>) {
  return (
    <Row
      align="middle"
      justify="space-between"
      className={classNames(chrome.header, className)}
      {...props}
    />
  );
}
