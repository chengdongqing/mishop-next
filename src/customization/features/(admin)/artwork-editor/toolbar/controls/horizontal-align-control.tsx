import SegmentedControl from "@/components/ui/segmented-control";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { useToolbarFields } from "./toolbar-fields";
import { EditorButton, EditorPopover } from "@pod/components";
import { OriginX } from "@pod/types/common";
import {
  AlignCenterOutlined,
  AlignLeftOutlined,
  AlignRightOutlined,
  CaretDownOutlined,
} from "@ant-design/icons";
import { Radio, Tooltip } from "antd";
import { memo } from "react";
import { toolbarClasses as styles } from "../toolbar-classes";

const HorizontalAlignControl = memo(function HorizontalAlignControl() {
  const editorT = useEditorT();

  const { textAlign } = useToolbarFields("textAlign");
  const edit = useLayerEdit();
  return (
    <EditorPopover
      styles={{
        container: {
          padding: 0,
        },
      }}
      content={
        <SegmentedControl
          as={Radio.Group}
          value={textAlign}
          buttonStyle={"solid"}
          onChange={(e) => {
            edit((draft) => {
              draft.tools.textAlign = e.target.value;
              draft.tools.textInkOffsetX = undefined;
            });
          }}
        >
          <Tooltip title={editorT("左对齐")}>
            <Radio.Button value={"left"}>
              <AlignLeftOutlined />
            </Radio.Button>
          </Tooltip>
          <Tooltip title={editorT("居中对齐")}>
            <Radio.Button value={"center"}>
              <AlignCenterOutlined />
            </Radio.Button>
          </Tooltip>
          <Tooltip title={editorT("右对齐")}>
            <Radio.Button value={"right"}>
              <AlignRightOutlined />
            </Radio.Button>
          </Tooltip>
        </SegmentedControl>
      }
    >
      <EditorButton title={editorT("文本对齐")}>
        {renderIcon(textAlign)}
        <CaretDownOutlined className={styles.caretDownIcon} />
      </EditorButton>
    </EditorPopover>
  );
});

function renderIcon(textAlign?: OriginX) {
  switch (textAlign) {
    case "left":
      return <AlignLeftOutlined />;
    case "right":
      return <AlignRightOutlined />;
    default:
      return <AlignCenterOutlined />;
  }
}

export default HorizontalAlignControl;
