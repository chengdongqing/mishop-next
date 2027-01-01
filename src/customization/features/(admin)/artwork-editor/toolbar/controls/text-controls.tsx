import { VerticalDividingLine } from "@pod/components";
import { IArtworkLayer } from "@pod/types/artwork";
import { Space } from "antd";
import { AutoScaleControl } from "./auto-scale-control";
import FontColorControl from "./font-color-control";
import FontFamilyControl from "./font-family-control";
import FontSizeControl from "./font-size-control";
import HorizontalAlignControl from "./horizontal-align-control";
import LetterSpacingControl from "./letter-spacing-control";
import LineHeightControl from "./line-height-control";
import ShadowControl from "./shadow-control";
import TextCurveControl from "./text-curve-control";
import TextSkewControl from "./text-skew-control";
import TextStrokeControl from "./text-stroke-control";

const TextControls = function TextControls({ layerType }: { layerType: IArtworkLayer["type"] }) {
  return (
    <Space size={0} separator={<VerticalDividingLine />}>
      <FontFamilyControl />
      <FontSizeControl />
      {layerType === "text" && <AutoScaleControl />}
      <HorizontalAlignControl />
      <FontColorControl />
      <TextStrokeControl />
      {layerType === "text" && (
        <>
          <TextCurveControl />
          <TextSkewControl />
          <LetterSpacingControl />
        </>
      )}
      {(layerType === "paragraph" || layerType === "neon") && <LineHeightControl />}
      {layerType !== "neon" && <ShadowControl />}
    </Space>
  );
};

export default TextControls;
