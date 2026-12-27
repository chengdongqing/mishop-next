import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { EditorButton } from "@pod/components";
import { ColorPicker } from "antd";
import { memo } from "react";

const BgColorControl = memo(function BgColorControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("fill");
  const edit = useLayerEdit();

  return (
    <ColorPicker
      value={tools.fill}
      onChangeComplete={(color) => {
        edit((draft) => {
          draft.tools.fill = color.toHexString();
        });
      }}
    >
      <EditorButton title={editorT("背景颜色")}>
        <div
          style={{
            fontSize: "14px",
            padding: "0 4px",
            borderBottom: `3px solid ${tools.fill}`,
          }}
        >
          A
        </div>
      </EditorButton>
    </ColorPicker>
  );
});

export default BgColorControl;
