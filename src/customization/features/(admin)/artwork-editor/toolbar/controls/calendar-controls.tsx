import { VerticalDividingLine } from "@pod/components";
import { Space } from "antd";
import FontColorControl from "./font-color-control";
import FontFamilyControl from "./font-family-control";
import ShadowControl from "./shadow-control";
import TextStrokeControl from "./text-stroke-control";

export default function CalendarControls() {
  return (
    <Space size={0} separator={<VerticalDividingLine />}>
      <FontFamilyControl />
      <FontColorControl />
      <TextStrokeControl />
      <ShadowControl />
    </Space>
  );
}
