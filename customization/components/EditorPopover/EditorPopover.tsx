import { Popover, PopoverProps } from "antd";

export function EditorPopover(props: PopoverProps) {
  return <Popover placement={"bottom"} trigger={"click"} {...props} />;
}
