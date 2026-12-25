import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { useToolbarFields } from "./toolbar-fields";
import { EditorButton } from "@pod/components";
import { ColorPicker } from "antd";
import { memo } from "react";

const FontColorControl = memo(function FontColorControl() {
  const editorT = useEditorT();

  const { fill: color } = useToolbarFields("fill");
  const edit = useLayerEdit();
  return (
    <ColorPicker
      value={color}
      onChangeComplete={(value) => {
        edit((draft) => {
          draft.tools.fill = value.toHexString();
        });
      }}
    >
      <EditorButton title={editorT("文本颜色")}>
        <div
          style={{
            fontSize: "14px",
            padding: "0 4px",
            borderBottom: `3px solid ${color}`,
          }}
        >
          A
        </div>
      </EditorButton>
    </ColorPicker>
  );
});

export default FontColorControl;
